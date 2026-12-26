from functools import partial
from uuid import UUID

from celery import Celery
from pydantic import BaseModel, ConfigDict, Field

from publish.accounts.flow import Connections
from publish.atlas import Atlas, Job, Result, Submission
from publish.atlas.broker import celery_app, send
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


def run(config: Connections | None, job: Job) -> Result:
    root, item = target(job)
    if item.status != "pending":
        return Result(status="unknown")
    if not config or config.mode != item.mode or not config.provider.publishing_enabled:
        return Result(
            status="failed",
            data={"error_code": "disabled", "error_message": "Publishing disabled."},
        )
    publish_target(root, config, item)
    return Result(
        status="completed"
        if item.status == "published"
        else "failed"
        if item.status == "failed"
        else "unknown",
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


def project(job: Job) -> None:
    root, item = target(job)
    if job.result and item.status in ("pending", "publishing"):
        finish(root, apply_result(item, job))


def build_atlas(
    settings: Settings, config: Connections | None, broker: Celery | None = None
) -> Atlas:
    app = broker or celery_app(f"redis://{settings.REDIS_HOST}:{settings.REDIS_PORT}/0")
    atlas = Atlas(partial(connect_atlas, settings), partial(send, app))
    atlas.register("facebook.publish", Target, partial(run, config))
    return atlas
