"""PostgreSQL fences all irreversible calls and worker completions."""

import logging
import random
from collections.abc import Callable
from contextlib import contextmanager
from threading import Event, Thread
from uuid import UUID

from psycopg import Connection, Error
from psycopg.types.json import Jsonb

from .telemetry import counter, histogram

Connect = Callable[[], Connection[dict]]


def backoff(number: int, minimum: int = 0) -> float:
    cap = min(300, 5 * 2 ** min(6, number - 1))
    return max(minimum, random.uniform(cap / 2, cap))


@contextmanager
def heartbeat(connect: Connect, key: UUID, number: int):
    stopped = Event()

    def renew():
        while not stopped.wait(5):
            try:
                with connect() as db:
                    if not db.execute(
                        """UPDATE atlas.jobs SET lease_until=least(deadline,clock_timestamp()+interval '20 seconds')
                      WHERE id=%s AND attempt_count=%s AND status='running' AND lease_until>clock_timestamp()""",
                        (key, number),
                    ).rowcount:
                        return
            except Error:
                logging.getLogger(__name__).warning("Heartbeat interrupted for %s", key)

    thread = Thread(target=renew, daemon=True)
    thread.start()
    try:
        yield
    finally:
        stopped.set()
        thread.join(timeout=1)


def begin_effect(
    connect: Connect, key: UUID, number: int, limits: dict[str, int]
) -> bool:
    with connect() as db:
        for scope, limit in sorted(limits.items()):
            if not db.execute(
                """INSERT INTO atlas.limits AS l VALUES (%s,date_trunc('minute',now()),1)
                ON CONFLICT(scope) DO UPDATE SET bucket=excluded.bucket,
                used=CASE WHEN l.bucket=excluded.bucket THEN l.used+1 ELSE 1 END
                WHERE l.bucket<>excluded.bucket OR l.used<%s""",
                (scope, limit),
            ).rowcount:
                db.rollback()
                return False
        if not db.execute(
            """UPDATE atlas.jobs SET effect_started=true WHERE id=%s AND attempt_count=%s
           AND status='running' AND lease_until>clock_timestamp() AND NOT effect_started""",
            (key, number),
        ).rowcount:
            raise RuntimeError("Inactive attempt")
        db.execute(
            "INSERT INTO atlas.events(job_id,event,attempt) VALUES (%s,'job.effect_started',%s)",
            (key, number),
        )
    return True


def settle(
    db: Connection[dict],
    key: UUID,
    number: int,
    status: str,
    data: dict,
    retry: bool = False,
    minimum: int = 0,
    expired: bool = False,
):
    delay = (
        backoff(number, minimum)
        if retry and number < 5 and status == "failed"
        else None
    )
    result = Jsonb({"status": status, "data": data})
    row = db.execute(
        """UPDATE atlas.jobs SET status=%s,result=%s,updated_at=clock_timestamp(),
       completed_at=CASE WHEN %s THEN NULL ELSE clock_timestamp() END,lease_until=NULL,
       retry_at=clock_timestamp()+%s*interval '1 second'
       WHERE id=%s AND attempt_count=%s AND status='running'
       AND (%s OR lease_until>clock_timestamp()) RETURNING *""",
        (
            "pending" if delay else status,
            None if delay else result,
            bool(delay),
            delay,
            key,
            number,
            expired,
        ),
    ).fetchone()
    if not row:
        return None
    if not db.execute(
        """UPDATE atlas.attempts SET status=%s,result=%s,completed_at=clock_timestamp()
        WHERE job_id=%s AND number=%s AND status='running'""",
        (status, result, key, number),
    ).rowcount:
        raise RuntimeError("Inactive attempt")
    counter("retry" if delay else status).add(1)
    if delay:
        db.execute("INSERT INTO atlas.outbox VALUES (%s,%s)", (key, row["retry_at"]))
    db.execute(
        "INSERT INTO atlas.events(job_id,event,attempt) VALUES (%s,%s,%s)",
        (key, "job.retry" if delay else "job." + status, number),
    )
    return row


def recover(connect: Connect) -> int:
    with connect() as db:
        rows = db.execute("""SELECT id,attempt_count,effect_started,extract(epoch from now()-lease_until) AS lag FROM atlas.jobs WHERE status='running'
            AND lease_until<=now() ORDER BY lease_until LIMIT 50 FOR UPDATE SKIP LOCKED""").fetchall()
        for row in rows:
            key, n = row["id"], row["attempt_count"]
            db.execute(
                "INSERT INTO atlas.events(job_id,event,attempt) VALUES (%s,'job.expired',%s)",
                (key, n),
            )
            histogram("recovery").record(float(row["lag"]) * 1000)
            uncertain = row["effect_started"]
            settle(
                db,
                key,
                n,
                "unknown" if uncertain else "failed",
                {
                    "error_code": "lease_expired",
                    "error_message": "Check the destination before posting again."
                    if uncertain
                    else "Worker timed out.",
                },
                retry=not uncertain,
                expired=True,
            )
        return len(rows)


def review(
    connect: Connect, key: UUID, attempt: int, actor: str, confirmed: dict | None = None
) -> bool:
    with connect() as db:
        if confirmed:
            changed = db.execute(
                """UPDATE atlas.jobs SET status='completed',result=%s,updated_at=now(),completed_at=now()
              WHERE id=%s AND status='unknown' AND attempt_count=%s""",
                (Jsonb({"status": "completed", "data": confirmed}), key, attempt),
            )
        else:
            changed = db.execute(
                """UPDATE atlas.jobs SET status='pending',result=NULL,completed_at=NULL,updated_at=now(),retry_at=now()
              WHERE id=%s AND status='failed' AND attempt_count=%s""",
                (key, attempt),
            )
        if not changed.rowcount:
            return False
        if not confirmed:
            db.execute("INSERT INTO atlas.outbox VALUES (%s,now())", (key,))
        db.execute(
            "INSERT INTO atlas.events(job_id,event,attempt,actor) VALUES (%s,%s,%s,%s)",
            (key, "job.reconciled" if confirmed else "job.replay", attempt, actor),
        )
        return True
