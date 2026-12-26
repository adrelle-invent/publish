"""Persistent execution with a synchronous Psycopg 3 connection per transaction."""

import logging
from collections.abc import Callable
from datetime import datetime
from typing import Literal
from uuid import UUID, uuid4

from psycopg import Connection
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field

log = logging.getLogger(__name__)
DB = Connection[dict]


class Submission(BaseModel):
    id: UUID = Field(default_factory=uuid4)
    task: str
    payload: dict
    idempotency_key: str = Field(min_length=1, max_length=512)


class Result(BaseModel):
    status: Literal["completed", "failed", "unknown"]
    data: dict = Field(default_factory=dict)


class Job(Submission):
    status: Literal["pending", "queued", "running", "completed", "failed", "unknown"]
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
            if job.status == "pending" and not self.enqueue(job.id):
                break
        return jobs

    def _insert(self, db: DB, s: Submission) -> Job:
        if s.task not in self.tasks:
            raise ValueError("Unregistered task")
        payload = (
            self.tasks[s.task][0].model_validate(s.payload).model_dump(mode="json")
        )
        row = db.execute(
            """INSERT INTO atlas.jobs(id,task,payload,idempotency_key)
            VALUES (%s,%s,%s,%s) ON CONFLICT (idempotency_key) DO NOTHING RETURNING *""",
            (s.id, s.task, Jsonb(payload), s.idempotency_key),
        ).fetchone()
        if row:
            event(db, s.id, "submitted")
        else:
            row = db.execute(
                "SELECT * FROM atlas.jobs WHERE idempotency_key=%s",
                (s.idempotency_key,),
            ).fetchone()
            if not row or row["task"] != s.task or row["payload"] != payload:
                raise ValueError("Conflicting submission")
        return Job.model_validate(row)

    def enqueue(self, key: UUID) -> bool:
        try:
            self.dispatch(key)
        except Exception:  # noqa: BLE001 - isolate adapter failures without exposing secrets
            log.warning("Dispatch unconfirmed for %s", key)
            return False
        with self.connect() as db:
            if db.execute(
                """UPDATE atlas.jobs SET status='queued',updated_at=clock_timestamp()
                WHERE id=%s AND status='pending'""",
                (key,),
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
                started_at=clock_timestamp(),updated_at=clock_timestamp()
                WHERE id=%s AND status IN ('pending','queued') RETURNING *""",
                (key,),
            ).fetchone()
            if not row:
                return None
            job = Job.model_validate(row)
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
            result = handler(job)
        except Exception:  # noqa: BLE001 - isolate adapter failures without exposing secrets
            log.error("Task outcome unconfirmed for %s", key)
            result = Result(status="unknown")
        with self.connect() as db:
            args = (result.status, Jsonb(result.model_dump(mode="json")), key, number)
            row = db.execute(
                """UPDATE atlas.jobs SET status=%s,result=%s,updated_at=clock_timestamp(),
                completed_at=clock_timestamp() WHERE id=%s AND attempt_count=%s AND status='running'
                RETURNING *""",
                args,
            ).fetchone()
            if (
                not row
                or not db.execute(
                    """UPDATE atlas.attempts SET status=%s,result=%s,completed_at=clock_timestamp()
                WHERE job_id=%s AND number=%s AND status='running'""",
                    args,
                ).rowcount
            ):
                raise RuntimeError("Inactive attempt")
            event(db, key, result.status, number)
            return Job.model_validate(row)
