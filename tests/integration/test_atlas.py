from concurrent.futures import ThreadPoolExecutor
from functools import partial
from uuid import uuid4

import pytest
from pydantic import BaseModel

from publish.atlas import Atlas, Result, Submission
from publish.config import Settings
from publish.core.database import connect_atlas

pytestmark = pytest.mark.infrastructure


class Payload(BaseModel):
    number: int


def test_competing_clients_and_workers():
    connect = partial(connect_atlas, Settings.model_validate({}))
    calls = []

    def dispatch(key):
        with connect() as db:
            assert db.execute(
                "SELECT id FROM atlas.jobs WHERE id=%s", (key,)
            ).fetchone()
        calls.append(key)

    def client():
        atlas = Atlas(connect, dispatch)
        atlas.register("test", Payload, lambda job: Result(status="completed"))
        return atlas

    key = str(uuid4())

    def submit(_):
        return (
            client()
            .submit(Submission(task="test", payload={"number": 1}, idempotency_key=key))
            .id
        )

    with ThreadPoolExecutor(4) as pool:
        ids = list(pool.map(submit, range(4)))
        assert len(set(ids)) == 1 and set(calls) == set(ids)
        assert (
            sum(
                bool(job)
                for job in pool.map(lambda i: client().execute(i, "worker"), ids)
            )
            == 1
        )
    atlas = client()
    job = atlas.get_job(ids[0])
    assert job and job.status == "completed" and job.attempt_count == 1
    assert len(atlas.history(job.id, attempts=True)) == 1
    assert [e["event"] for e in atlas.history(job.id)] == [
        "job.submitted",
        "job.dispatched",
        "job.claimed",
        "job.started",
        "job.completed",
    ]
    with pytest.raises(ValueError):
        atlas.submit(
            Submission(task="test", payload={"number": 2}, idempotency_key=key)
        )


def test_pending_and_ambiguous():
    def unavailable(_):
        raise RuntimeError("private")

    atlas = Atlas(partial(connect_atlas, Settings.model_validate({})), unavailable)
    s = Submission(task="test", payload={"number": 1}, idempotency_key=str(uuid4()))
    with pytest.raises(ValueError):
        atlas.submit(s)
    atlas.register("test", Payload, unavailable)
    atlas.submit(s)
    pending = atlas.get_job(s.id)
    assert pending and pending.status == "pending"
    job = atlas.execute(s.id, "fast")
    assert job and job.result == Result(status="unknown")
    assert atlas.execute(s.id, "duplicate") is None


def test_schedule_guard_and_batch_cancel():
    from datetime import UTC, datetime, timedelta

    sent = []
    atlas = Atlas(partial(connect_atlas, Settings.model_validate({})), sent.append)
    atlas.register("test", Payload, lambda job: Result(status="completed"))
    future = datetime.now(UTC) + timedelta(days=1)
    batch = [
        Submission(
            task="test",
            payload={"number": i},
            idempotency_key=str(uuid4()),
            scheduled_at=future,
        )
        for i in range(2)
    ]
    keys = [job.id for job in atlas.submit_many(batch)]
    assert not sent
    assert atlas.execute(keys[0], "early") is None
    later = future + timedelta(hours=1)
    assert atlas.change_schedule(keys, 0, later) == 1
    assert atlas.submit(batch[0]).scheduled_at == later
    with pytest.raises(ValueError):
        atlas.change_schedule(keys, 0, None)
    assert atlas.change_schedule(keys, 1, None) == 2
    for key in keys:
        assert atlas.execute(key, "stale") is None
        assert not atlas.history(key, attempts=True)
        assert atlas.history(key)[-1]["event"] == "job.cancelled"
    with atlas.connect() as db:
        assert not db.execute(
            "SELECT FROM atlas.outbox WHERE job_id=ANY(%s)", (keys,)
        ).fetchall()


def test_claim_blocks_changes_to_all_targets():
    from datetime import UTC, datetime, timedelta
    from threading import Event

    started, release = Event(), Event()

    def handler(job):
        started.set()
        assert release.wait(10)
        return Result(status="completed")

    atlas = Atlas(partial(connect_atlas, Settings.model_validate({})), lambda _: None)
    atlas.register("test", Payload, handler)
    future = datetime.now(UTC) + timedelta(days=1)
    batch = [
        Submission(
            task="test",
            payload={"number": i},
            idempotency_key=str(uuid4()),
            scheduled_at=future,
        )
        for i in range(2)
    ]
    keys = [job.id for job in atlas.submit_many(batch)]
    # Advance the job clock without making these test deliveries visible to a live scheduler.
    with atlas.connect() as db:
        db.execute("UPDATE atlas.jobs SET scheduled_at=now() WHERE id=ANY(%s)", (keys,))
    with ThreadPoolExecutor(1) as pool:
        execution = pool.submit(atlas.execute, keys[0], "active")
        try:
            assert started.wait(5)
            for change in (None, future):
                with pytest.raises(ValueError):
                    atlas.change_schedule(keys, 0, change)
            assert atlas.execute(keys[0], "duplicate") is None
            untouched = atlas.get_job(keys[1])
            assert (
                untouched
                and untouched.generation == 0
                and untouched.status == "pending"
            )
        finally:
            release.set()
        result = execution.result()
        assert result and result.status == "completed"
    atlas.change_schedule(keys[1:], 0, None)


@pytest.mark.parametrize("effect", [False, True])
def test_expired_lease_fences_late_worker(effect):
    import time

    from publish.atlas.recovery import begin_effect, recover, review

    connect = partial(connect_atlas, Settings.model_validate({}))
    atlas = Atlas(connect, lambda _: None)

    def expire(job):
        if effect:
            assert begin_effect(connect, job.id, 1, {"test:" + str(job.id): 1})
        with connect() as db:
            db.execute("UPDATE atlas.jobs SET lease_until=now() WHERE id=%s", (job.id,))
        recover(connect)
        return Result(status="completed")

    atlas.register("test", Payload, expire)
    job = atlas.submit(
        Submission(task="test", payload={"number": 1}, idempotency_key=str(uuid4()))
    )
    assert atlas.execute(job.id, "late") is None
    # Another scheduler may own the SKIP LOCKED row until its transaction commits.
    deadline = time.monotonic() + 2
    current = atlas.get_job(job.id)
    while current and current.status == "running" and time.monotonic() < deadline:
        time.sleep(0.05)
        current = atlas.get_job(job.id)
    assert current and current.status == ("unknown" if effect else "pending")
    assert not review(connect, job.id, 1, "owner")
    assert atlas.execute(job.id, "duplicate") is None
    if not effect:
        with connect() as db:
            db.execute("UPDATE atlas.jobs SET retry_at=now() WHERE id=%s", (job.id,))
        atlas.tasks["test"] = (Payload, lambda _: Result(status="failed"))
        failed = atlas.execute(job.id, "next")
        assert failed and failed.status == "failed"
        assert review(connect, job.id, 2, "owner")
        assert not review(connect, job.id, 2, "owner")
        assert atlas.execute(job.id, "replay")


def test_notification_order():
    import json

    from publish.publishing.review import record

    atlas = Atlas(partial(connect_atlas, Settings.model_validate({})), lambda _: None)
    page = str(uuid4().int)[:18]
    for timestamp, verb in [(20, "remove"), (20, "remove"), (10, "add")]:
        record(
            atlas,
            json.dumps(
                {
                    "entry": [
                        {
                            "id": page,
                            "time": timestamp,
                            "changes": [
                                {
                                    "field": "feed",
                                    "value": {"post_id": page + "_1", "verb": verb},
                                }
                            ],
                        }
                    ]
                }
            ).encode(),
        )
    with atlas.connect() as db:
        assert db.execute(
            "SELECT action FROM facebook_notifications WHERE page=%s", (page,)
        ).fetchall() == [{"action": "remove"}]


def test_persistent_subscriber():
    from publish.atlas.delivery import deliver_one

    atlas = Atlas(partial(connect_atlas, Settings.model_validate({})), lambda _: None)
    task = str(uuid4())
    atlas.register(task, Payload, lambda _: Result(status="completed"))
    job = atlas.submit(
        Submission(task=task, payload={"number": 1}, idempotency_key=str(uuid4()))
    )
    atlas.execute(job.id, "worker")
    seen = set()

    def handler(current, event_id):
        if event_id not in seen:
            seen.add(event_id)
            raise RuntimeError

    assert deliver_one(atlas, task, handler)
    assert not deliver_one(atlas, task, handler)
    with atlas.connect() as db:
        db.execute(
            "UPDATE atlas.deliveries SET available_at=now() WHERE event_id=%s",
            (next(iter(seen)),),
        )
    assert deliver_one(atlas, task, handler)
    assert len(seen) == 1 and not deliver_one(atlas, task, handler)
