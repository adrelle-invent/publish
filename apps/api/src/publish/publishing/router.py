from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Request
from psycopg import Error

from publish.accounts.flow import Config
from publish.atlas import Atlas, Job
from publish.posts.models import DocumentId, Revision
from publish.posts.repository import listing, load, workspace
from publish.publishing.models import Publication
from publish.publishing.repository import publications, reserve
from publish.publishing.tasks import apply_result, submission
from publish.workspaces.dependencies import Owner

router = APIRouter(prefix="/workspaces/{workspace_id}")


@router.get("/posts/{post_id}/publications")
def results(
    request: Request, workspace_id: str, post_id: DocumentId, owner: Owner
) -> list[Publication]:
    root = workspace(workspace_id)
    items = publications(root, load(root.collection("posts").document(post_id)))
    for i, item in enumerate(items):
        if item.job_id and item.status in ("pending", "publishing"):
            job = request.app.state.atlas.get_job(UUID(item.job_id))
            if job and job.payload == submission(workspace_id, item).payload:
                items[i] = apply_result(item, job)
    return items


@router.get("/publications")
def history(
    workspace_id: str,
    owner: Owner,
    limit: int = Query(20, ge=1, le=50),
    cursor: DocumentId | None = None,
) -> dict:
    return listing(workspace(workspace_id), "publications", limit, cursor)


@router.get("/publications/{publication_id}")
def detail(workspace_id: str, owner: Owner, publication_id: DocumentId) -> Publication:
    data = (
        workspace(workspace_id)
        .collection("publications")
        .document(publication_id)
        .get(timeout=5)
        .to_dict()
    )
    if not data:
        raise HTTPException(404, "Publication unavailable")
    return Publication.model_validate(data)


@router.post("/posts/{post_id}/publish", status_code=202)
def publish(
    request: Request,
    workspace_id: str,
    post_id: DocumentId,
    owner: Owner,
    body: Revision,
    config: Config,
) -> dict:
    root = workspace(workspace_id)
    post, claimed = reserve(
        root, post_id, body.revision, config.mode, config.provider.publishing_enabled
    )
    items = claimed or publications(root, post)
    submissions = [
        submission(workspace_id, item)
        for item in items
        if item.job_id and item.status == "pending"
    ]
    atlas: Atlas = request.app.state.atlas
    if submissions:
        try:
            atlas.submit_many(submissions)
        except Error:
            raise HTTPException(
                503, "Submission unconfirmed. Resubmit the same revision."
            ) from None
    return {"post_id": post.id, "status": post.status, "publications": items}


def scoped(request: Request, workspace_id: str, job_id: UUID) -> Job:
    job = request.app.state.atlas.get_job(job_id)
    if not job or job.payload.get("workspace_id") != workspace_id:
        raise HTTPException(404, "Job unavailable")
    return job


@router.get("/jobs/{job_id}")
def status(request: Request, workspace_id: str, job_id: UUID, owner: Owner) -> dict:
    return scoped(request, workspace_id, job_id).model_dump(
        exclude={"payload", "idempotency_key"}
    )


@router.get("/jobs/{job_id}/attempts")
def attempts(
    request: Request, workspace_id: str, job_id: UUID, owner: Owner
) -> list[dict]:
    scoped(request, workspace_id, job_id)
    return request.app.state.atlas.history(job_id, attempts=True)


@router.get("/jobs/{job_id}/history")
def events(
    request: Request, workspace_id: str, job_id: UUID, owner: Owner
) -> list[dict]:
    scoped(request, workspace_id, job_id)
    return request.app.state.atlas.history(job_id)
