import logging
from contextlib import ExitStack
from socket import gethostname
from uuid import UUID

from publish.atlas.broker import celery_app
from publish.config import Settings
from publish.publishing.tasks import build_atlas, project
from publish.resources import resources

settings = Settings.model_validate({})
app = celery_app(f"redis://{settings.REDIS_HOST}:{settings.REDIS_PORT}/0")


@app.task(name="atlas.execute", time_limit=95)
def execute(job_id: str) -> None:
    with ExitStack() as stack:
        atlas = build_atlas(settings, resources(settings, stack), app)
        job = atlas.execute(UUID(job_id), gethostname())
        if job:
            try:
                project(job)
            except Exception:  # noqa: BLE001 - the committed outcome is authoritative
                logging.getLogger(__name__).error("Projection failed for %s", job.id)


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
