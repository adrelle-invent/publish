"""Persistent execution with a synchronous Psycopg 3 connection per transaction."""

import logging
from collections.abc import Callable
from datetime import datetime
from typing import Literal
from uuid import UUID, uuid4

from psycopg import Connection
from psycopg.types.json import Jsonb
from pydantic import AwareDatetime, BaseModel, Field

from .recovery import heartbeat, settle
from .telemetry import counter, histogram, parent, span

log = logging.getLogger(__name__)
DB = Connection[dict]


class Submission(BaseModel):
    id: UUID = Field(default_factory=uuid4)
    scheduled_at: AwareDatetime | None = None
    task: str
    payload: dict
    idempotency_key: str = Field(min_length=1, max_length=512)


class Result(BaseModel):
    status: Literal["completed", "failed", "unknown"]
    retryable: bool = False
    retry_after: int = 0
    data: dict = Field(default_factory=dict)


class Job(Submission):
    traceparent: str | None = Field(None, exclude=True)
    generation: int
    retry_at: datetime | None = None
    status: Literal[
        "pending", "queued", "cancelled", "running", "completed", "failed", "unknown"
    ]
    attempt_count: int
    result: Result | None
    created_at: datetime
    updated_at: datetime
    started_at: datetime | None
    completed_at: datetime | None


def event(db: DB, key: UUID, name: str, attempt: int | None = None):
    db.execute(
        "INSERT INTO atlas.events(job_id,event,attempt) VALUES (%s,%s,%s)",
        (key, "job." + name, attempt),
    )


class Atlas:
    def __init__(self, connect: Callable[[], DB], dispatch: Callable[[UUID], None]):
        self.connect = connect
        self.dispatch = dispatch
        self.tasks: dict[str, tuple[type[BaseModel], Callable[[Job], Result]]] = {}

    def register(
        self, name: str, schema: type[BaseModel], handler: Callable[[Job], Result]
    ):
        if name in self.tasks:
            raise ValueError("Duplicate task")
        self.tasks[name] = schema, handler

    def submit(self, submission: Submission) -> Job:
        return self.submit_many([submission])[0]

    def submit_many(self, submissions: list[Submission]) -> list[Job]:
        with self.connect() as db:
            jobs = [self._insert(db, s) for s in submissions]
        for job in jobs:
            if (
                job.status == "pending"
                and not job.scheduled_at
                and not self.enqueue(job.id, job.generation)
            ):
                break
        return jobs

    def _insert(self, db: DB, s: Submission) -> Job:
        if s.task not in self.tasks:
            raise ValueError("Unregistered task")
        payload = (
            self.tasks[s.task][0].model_validate(s.payload).model_dump(mode="json")
        )
        row = db.execute(
            """INSERT INTO atlas.jobs(id,task,payload,idempotency_key,scheduled_at,original_schedule,traceparent)
            VALUES (%s,%s,%s,%s,%s,%s,%s) ON CONFLICT (idempotency_key) DO NOTHING RETURNING *""",
            (
                s.id,
                s.task,
                Jsonb(payload),
                s.idempotency_key,
                s.scheduled_at,
                s.scheduled_at,
                parent(),
            ),
        ).fetchone()
        if row:
            counter("submitted").add(1)
            event(db, s.id, "submitted")
            db.execute(
                "INSERT INTO atlas.outbox VALUES (%s,coalesce(%s,now()+interval '10 seconds'))",
                (s.id, s.scheduled_at),
            )
            if s.scheduled_at:
                event(db, s.id, "scheduled")
        else:
            row = db.execute(
                "SELECT * FROM atlas.jobs WHERE idempotency_key=%s",
                (s.idempotency_key,),
            ).fetchone()
            if (
                not row
                or row["task"] != s.task
                or row["payload"] != payload
                or row["original_schedule"] != s.scheduled_at
            ):
                raise ValueError("Conflicting submission")
        return Job.model_validate(row)

    def change_schedule(
        self, keys: list[UUID], generation: int, when: datetime | None
    ) -> int:
        """Serialize all target changes with worker claims, in stable lock order."""
        with self.connect() as db:
            rows = db.execute(
                """SELECT id,status,generation,scheduled_at,attempt_count FROM atlas.jobs
                WHERE id=ANY(%s) ORDER BY id FOR UPDATE""",
                (keys,),
            ).fetchall()
            if (
                not keys
                or len(rows) != len(keys)
                or any(
                    not row["scheduled_at"]
                    or row["generation"] != generation
                    or row["attempt_count"] > 0
                    or row["status"] not in ("pending", "queued")
                    for row in rows
                )
            ):
                raise ValueError("Schedule changed or already claimed")
            if when:
                valid = db.execute(
                    "SELECT 1 WHERE %s>clock_timestamp()", (when,)
                ).fetchone()
                if not when.tzinfo or not valid:
                    raise ValueError("Choose a future time")
                db.execute(
                    """UPDATE atlas.jobs SET status='pending',scheduled_at=%s,
                    generation=generation+1,updated_at=now() WHERE id=ANY(%s)""",
                    (when, keys),
                )
                db.execute(
                    "UPDATE atlas.outbox SET available_at=%s WHERE job_id=ANY(%s)",
                    (when, keys),
                )
            else:
                db.execute(
                    """UPDATE atlas.jobs SET status='cancelled',generation=generation+1,
                    completed_at=now(),updated_at=now() WHERE id=ANY(%s)""",
                    (keys,),
                )
                db.execute("DELETE FROM atlas.outbox WHERE job_id=ANY(%s)", (keys,))
            for key in keys:
                event(db, key, "rescheduled" if when else "cancelled")
        return generation + 1

    def dispatch_due(self) -> bool:
        # Reserve one delivery briefly. Never hold a row lock during broker I/O.
        with self.connect() as db:
            row = db.execute("""WITH due AS (
                SELECT o.job_id,j.generation FROM atlas.outbox o JOIN atlas.jobs j ON j.id=o.job_id
                WHERE o.available_at<=now() ORDER BY o.available_at,o.job_id
                LIMIT 1 FOR UPDATE OF o SKIP LOCKED)
                UPDATE atlas.outbox o SET available_at=now()+interval '30 seconds'
                FROM due WHERE o.job_id=due.job_id RETURNING o.job_id,due.generation""").fetchone()
        return bool(row and self.enqueue(row["job_id"], row["generation"]))

    def enqueue(self, key: UUID, generation: int = 0) -> bool:
        try:
            job = self.get_job(key)
            with span("dispatch", job.traceparent if job else None, job_id=str(key)):
                self.dispatch(key)
        except Exception:  # noqa: BLE001 - isolate adapter failures without exposing secrets
            log.warning("Dispatch unconfirmed for %s", key)
            return False
        with self.connect() as db:
            if db.execute(
                """UPDATE atlas.jobs SET status='queued',updated_at=clock_timestamp()
                WHERE id=%s AND status='pending' AND generation=%s AND (scheduled_at IS NULL OR scheduled_at<=now())""",
                (key, generation),
            ).rowcount:
                event(db, key, "dispatched")
        return True

    def get_job(self, key: UUID) -> Job | None:
        with self.connect() as db:
            row = db.execute("SELECT * FROM atlas.jobs WHERE id=%s", (key,)).fetchone()
            return Job.model_validate(row) if row else None

    def history(self, key: UUID, *, attempts: bool = False) -> list[dict]:
        with self.connect() as db:
            if attempts:
                return db.execute(
                    "SELECT * FROM atlas.attempts WHERE job_id=%s ORDER BY number",
                    (key,),
                ).fetchall()
            return db.execute(
                "SELECT * FROM atlas.events WHERE job_id=%s ORDER BY id", (key,)
            ).fetchall()

    def execute(self, key: UUID, worker: str) -> Job | None:
        # A fast consumer may claim before the producer receives broker confirmation.
        with self.connect() as db:
            row = db.execute(
                """UPDATE atlas.jobs SET status='running',attempt_count=attempt_count+1,
                lease_until=clock_timestamp()+interval '20 seconds', deadline=clock_timestamp()+interval '90 seconds',effect_started=false,retry_at=NULL,started_at=clock_timestamp(),updated_at=clock_timestamp()
                WHERE id=%s AND status IN ('pending','queued') AND (retry_at IS NULL OR retry_at<=now()) AND (scheduled_at IS NULL OR scheduled_at<=now()) RETURNING *""",
                (key,),
            ).fetchone()
            if not row:
                counter("duplicate").add(1)
                return None
            job = Job.model_validate(row)
            db.execute("DELETE FROM atlas.outbox WHERE job_id=%s", (key,))
            number = job.attempt_count
            db.execute(
                "INSERT INTO atlas.attempts(job_id,number,worker) VALUES (%s,%s,%s)",
                (key, number, worker),
            )
            event(db, key, "claimed", number)
            event(db, key, "started", number)
        try:
            schema, handler = self.tasks[job.task]
            schema.model_validate(job.payload)
            if job.started_at:
                histogram("queue").record(
                    max(
                        0,
                        (
                            job.started_at - (job.scheduled_at or job.created_at)
                        ).total_seconds()
                        * 1000,
                    )
                )
                if job.scheduled_at and number == 1:
                    histogram("schedule").record(
                        max(
                            0,
                            (job.started_at - job.scheduled_at).total_seconds() * 1000,
                        )
                    )
            with (
                heartbeat(self.connect, key, number),
                span(
                    "execution", job.traceparent, job_id=str(key), attempt=number
                ) as current,
            ):
                result = handler(job)
                current.set_attribute("outcome", result.status)
        except Exception:  # noqa: BLE001 - isolate adapter failures without exposing secrets
            log.error("Task outcome unconfirmed for %s", key)
            result = Result(status="unknown")
        with self.connect() as db:
            row = settle(
                db,
                key,
                number,
                result.status,
                result.data,
                result.retryable,
                result.retry_after,
            )
            return Job.model_validate(row) if row else None
