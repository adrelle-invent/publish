from functools import partial
from uuid import UUID

from celery import Celery
from pydantic import BaseModel, ConfigDict, Field

from publish.accounts.flow import Connections
from publish.atlas import Atlas, Job, Result, Submission
from publish.atlas.broker import celery_app, send
from publish.atlas.recovery import Connect, begin_effect
from publish.config import Settings
from publish.core.database import connect_atlas
from publish.posts.repository import workspace
from publish.publishing.models import Publication
from publish.publishing.repository import finish
from publish.publishing.service import publish_target


class Target(BaseModel):
    model_config = ConfigDict(extra="forbid")
    workspace_id: str = Field(min_length=1, pattern=r"^[^/]+$")
    publication_id: str = Field(min_length=1, pattern=r"^[^/]+$")


def submission(workspace_id: str, item: Publication) -> Submission:
    return Submission(
        id=UUID(str(item.job_id)),
        task="facebook.publish",
        payload={"workspace_id": workspace_id, "publication_id": item.id},
        idempotency_key=f"publish:{workspace_id}:{item.id}",
    )


def target(job: Job):
    payload = Target.model_validate(job.payload)
    root = workspace(payload.workspace_id)
    item = Publication.model_validate(
        root.collection("publications")
        .document(payload.publication_id)
        .get(timeout=5)
        .to_dict()
    )
    if item.job_id != str(job.id) or item.id != payload.publication_id:
        raise ValueError("Publication mismatch")
    return root, item


def run(connect: Connect, config: Connections | None, job: Job) -> Result:
    root, item = target(job)
    if item.status != "pending" and not (
        job.attempt_count > 1 and item.status in ("failed", "publishing")
    ):
        return Result(status="unknown")
    if not config or config.mode != item.mode or not config.provider.publishing_enabled:
        return Result(
            status="failed",
            data={"error_code": "disabled", "error_message": "Publishing disabled."},
        )
    item.error_code = item.error_message = None

    def permit(page: str):
        return begin_effect(
            connect,
            job.id,
            job.attempt_count,
            {
                "facebook:" + config.mode: 300,
                "facebook:" + config.mode + ":" + page: 60,
            },
        )

    wait = publish_target(root, config, item, permit)
    return Result(
        status="completed"
        if item.status == "published"
        else "failed"
        if item.status == "failed"
        else "unknown",
        retryable=item.error_code
        in ("rate_limited", "image_unavailable", "execution_error"),
        retry_after=wait,
        data=item.model_dump(
            mode="json",
            include={"external_post_id", "published_at", "error_code", "error_message"},
        ),
    )


def apply_result(item: Publication, job: Job) -> Publication:
    if not job.result:
        return item
    status = "published" if job.status == "completed" else job.status
    data = job.result.data or {
        "error_code": "unconfirmed",
        "error_message": "Check the Page before posting again.",
    }
    return Publication.model_validate(
        {**item.model_dump(), **data, "status": status, "updated_at": job.completed_at}
    )


def project(job: Job, event_id: int = 0) -> None:
    root, item = target(job)
    if event_id:
        item.last_event = event_id
    if job.status == "cancelled":
        if item.status != "cancelled":
            item.status = "cancelled"
            finish(root, item)
    elif job.result:
        finish(root, apply_result(item, job))
    elif job.attempt_count and item.status == "failed":
        item.status = "pending"
        item.error_message = item.error_code = None
        finish(root, item)


def build_atlas(
    settings: Settings, config: Connections | None, broker: Celery | None = None
) -> Atlas:
    app = broker or celery_app(f"redis://{settings.REDIS_HOST}:{settings.REDIS_PORT}/0")
    atlas = Atlas(partial(connect_atlas, settings), partial(send, app))
    atlas.register("facebook.publish", Target, partial(run, atlas.connect, config))
    return atlas
