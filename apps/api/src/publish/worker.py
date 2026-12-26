from contextlib import ExitStack
from socket import gethostname
from uuid import UUID

from publish.atlas.broker import celery_app
from publish.atlas.telemetry import setup, span
from publish.config import Settings
from publish.publishing.tasks import build_atlas, project
from publish.resources import resources

settings = Settings.model_validate({})
app = celery_app(f"redis://{settings.REDIS_HOST}:{settings.REDIS_PORT}/0")


@app.task(bind=True, name="atlas.execute", time_limit=95)
def execute(self, job_id: str) -> None:
    setup("worker")
    headers = self.request.headers or {}
    with (
        ExitStack() as stack,
        span("celery", headers.get("traceparent"), job_id=job_id),
    ):
        atlas = build_atlas(settings, resources(settings, stack), app)
        atlas.execute(UUID(job_id), gethostname())


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("job_id", type=UUID)
    with ExitStack() as stack:
        atlas = build_atlas(settings, resources(settings, stack), app)
        job = atlas.get_job(parser.parse_args().job_id)
        if not job:
            parser.error("Job unavailable")
        if job.status == "pending":
            if not atlas.enqueue(job.id, job.generation):
                parser.error("Broker unavailable")
        elif job.result:
            project(job)
        else:
            parser.error("Job already queued or running")
