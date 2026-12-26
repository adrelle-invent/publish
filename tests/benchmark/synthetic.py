"""Synthetic provider and load driver. Run only on isolated benchmark services."""

import json
import os
import platform
import resource
import time
from concurrent.futures import ThreadPoolExecutor
from functools import partial
from uuid import UUID, uuid4

from pydantic import BaseModel
from redis import Redis

from publish.atlas import Atlas, Job, Result, Submission
from publish.atlas.broker import celery_app, send
from publish.atlas.recovery import begin_effect
from publish.config import Settings
from publish.core.database import connect_atlas

settings = Settings.model_validate({})
if (settings.PG_HOST, settings.PG_PORT, settings.REDIS_HOST, settings.REDIS_PORT) != (
    "127.0.0.1",
    25432,
    "127.0.0.1",
    26379,
):
    raise RuntimeError("Use isolated benchmark ports")
app = celery_app("redis://127.0.0.1:26379/0")
connect = partial(connect_atlas, settings)
atlas = Atlas(connect, partial(send, app))


class Scenario(BaseModel):
    case: str
    latency_ms: int


def simulate(job: Job) -> Result:
    time.sleep(job.payload["latency_ms"] / 1000)
    case = job.payload["case"]
    if case == "outage" or (job.attempt_count == 1 and case in ("transient", "429")):
        return Result(status="failed", retryable=True, data={"error_code": case})
    if case == "ambiguous":
        return Result(status="unknown")
    begin_effect(connect, job.id, job.attempt_count, {})
    with connect() as db:
        db.execute("INSERT INTO simulated_effects VALUES (%s)", (job.id,))
        for _ in range(2 if case == "duplicate" else 1):
            db.execute(
                "INSERT INTO simulated_notifications VALUES (%s) ON CONFLICT DO NOTHING",
                (job.id,),
            )
    return Result(status="unknown" if case == "lost" else "completed")


atlas.register("simulate", Scenario, simulate)


@app.task(name="atlas.execute", time_limit=95)
def execute(key: str):
    atlas.execute(UUID(key), "synthetic")


def run(rate: int, burst: bool, count: int):
    run_id = str(uuid4())
    cases = os.getenv("CASES", "ok,transient,429,duplicate,lost,ambiguous,ok,ok").split(
        ","
    )
    redis = Redis(host="127.0.0.1", port=26379, decode_responses=True)
    start = time.monotonic()

    def submit(i):
        case = cases[i % len(cases)]
        job = atlas.submit(
            Submission(
                task="simulate",
                idempotency_key=f"{run_id}:{i}",
                payload={
                    "case": case,
                    "latency_ms": int(os.getenv("LATENCY_MS", "20")),
                },
            )
        )
        if case == "duplicate":
            send(app, job.id)

    with ThreadPoolExecutor(4) as pool:
        futures = []
        for i in range(count):
            if not burst:
                time.sleep(max(0, start + i * 86400 / rate - time.monotonic()))
            futures.append(pool.submit(submit, i))
        for f in futures:
            f.result()
    submitted = time.monotonic() - start
    with connect() as db:
        db.autocommit = True
        while True:
            row = db.execute(
                """WITH j AS (SELECT * FROM atlas.jobs WHERE idempotency_key LIKE %s)
              SELECT count(*) accepted,count(completed_at) terminal,count(*) FILTER(WHERE status='unknown') uncertain,
              count(*) FILTER(WHERE status='failed') failed,
              count(*) FILTER(WHERE status='completed' AND NOT EXISTS(SELECT FROM simulated_effects WHERE job_id=j.id)) missing_effects,
              (SELECT count(*)-count(distinct job_id) FROM simulated_effects JOIN j ON j.id=job_id) duplicate_effects,
              (SELECT count(*) FROM simulated_notifications JOIN j ON j.id=job_id) webhook_receipts,
              percentile_cont(ARRAY[0.5,0.95,0.99]) WITHIN GROUP(ORDER BY extract(epoch FROM a.started_at-j.created_at)*1000) start_ms,
              percentile_cont(ARRAY[0.5,0.95,0.99]) WITHIN GROUP(ORDER BY extract(epoch FROM j.completed_at-j.started_at)*1000) execution_ms,
              max(extract(epoch FROM j.completed_at-j.created_at)) FILTER(WHERE attempt_count>1) recovery_seconds
              FROM j LEFT JOIN (SELECT job_id,started_at FROM atlas.attempts WHERE number=1) a ON a.job_id=j.id""",
                (run_id + ":%",),
            ).fetchone()
            assert row
            if row["terminal"] == count or time.monotonic() - start > submitted + 150:
                break
            time.sleep(0.25)
        elapsed = time.monotonic() - start
        stats = db.execute("""SELECT pg_database_size(current_database()) db_bytes,numbackends,xact_commit,blks_read,blks_hit
         FROM pg_stat_database WHERE datname=current_database()""").fetchone()
    info = dict(redis.info())
    usage = resource.getrusage(resource.RUSAGE_SELF)
    print(
        json.dumps(
            dict(
                rate=rate,
                burst=burst,
                elapsed=elapsed,
                submission_seconds=submitted,
                terminal_per_second=row["terminal"] / elapsed,
                outstanding=count - row["terminal"],
                **row,
                postgres=stats,
                redis_bytes=info.get("used_memory"),
                redis_ops=info.get("instantaneous_ops_per_sec"),
                driver_cpu_seconds=usage.ru_utime + usage.ru_stime,
                driver_peak_kib=usage.ru_maxrss,
            ),
            default=float,
        ),
        flush=True,
    )
    if row["terminal"] != count or row["duplicate_effects"] or row["missing_effects"]:
        raise RuntimeError("Reliability check failed")


if __name__ == "__main__":
    with connect() as db:
        db.execute("CREATE TABLE IF NOT EXISTS simulated_effects(job_id uuid)")
        db.execute(
            "CREATE TABLE IF NOT EXISTS simulated_notifications(job_id uuid PRIMARY KEY)"
        )
    print(
        json.dumps(
            {
                "platform": platform.platform(),
                "cpu_count": os.cpu_count(),
                "python": platform.python_version(),
            }
        ),
        flush=True,
    )
    for rate, n in [(1000, 2), (10000, 3), (100000, 12), (1000000, 120)]:
        if int(os.getenv("TIER", str(rate))) != rate:
            continue
        run(rate, False, int(os.getenv("SAMPLES", str(n))))
        run(rate, True, int(os.getenv("BURST", str(max(8, n)))))
