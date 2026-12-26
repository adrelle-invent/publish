import logging
from collections.abc import Callable

from publish.atlas import Atlas, Job

from .telemetry import histogram, span


def deliver_one(atlas: Atlas, task: str, handler: Callable[[Job, int], None]) -> bool:
    with atlas.connect() as db:
        row = db.execute(
            """WITH due AS (
            SELECT d.event_id,e.job_id,e.created_at FROM atlas.deliveries d JOIN atlas.events e ON d.event_id=e.id
            JOIN atlas.jobs j ON j.id=e.job_id WHERE j.task=%s AND d.delivered_at IS NULL AND d.available_at<=now()
            ORDER BY d.available_at,d.event_id LIMIT 1 FOR UPDATE OF d SKIP LOCKED)
            UPDATE atlas.deliveries d SET available_at=now()+least(300,5*power(2,least(6,d.attempts)))*interval '1 second',
            attempts=attempts+1 FROM due WHERE d.event_id=due.event_id RETURNING extract(epoch from now()-due.created_at) AS lag,due.job_id,d.event_id,d.attempts""",
            (task,),
        ).fetchone()
    if not row:
        return False
    job = atlas.get_job(row["job_id"])
    if job:
        try:
            with span("delivery", job.traceparent, job_id=str(job.id)):
                handler(job, row["event_id"])
                histogram("delivery_lag").record(float(row["lag"]) * 1000)
        except Exception:  # noqa: BLE001 - never log a subscriber payload
            logging.getLogger(__name__).warning(
                "Delivery deferred for event %s", row["event_id"]
            )
            return True
        with atlas.connect() as db:
            db.execute(
                "UPDATE atlas.deliveries SET delivered_at=now() WHERE event_id=%s AND attempts=%s",
                (row["event_id"], row["attempts"]),
            )
    return True
