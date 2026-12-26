from datetime import UTC, datetime, timedelta
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Request
from firebase_admin import firestore
from psycopg import Error
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field

from publish.accounts.flow import Config
from publish.atlas import Atlas, Job
from publish.posts.models import DocumentId, Revision
from publish.posts.repository import listing, load, workspace
from publish.publishing.models import Publication
from publish.publishing.repository import publications, reserve
from publish.publishing.tasks import apply_result, submission
from publish.workspaces.dependencies import Owner

router = APIRouter(prefix="/workspaces/{workspace_id}")


class PublicationView(Publication):
    scheduled_at: datetime | None = None


@router.get("/posts/{post_id}/publications")
def results(
    request: Request, workspace_id: str, post_id: DocumentId, owner: Owner
) -> list[PublicationView]:
    root = workspace(workspace_id)
    items = [
        PublicationView(**item.model_dump())
        for item in publications(root, load(root.collection("posts").document(post_id)))
    ]
    for i, item in enumerate(items):
        if item.job_id:
            job = request.app.state.atlas.get_job(UUID(item.job_id))
            if job and job.payload == submission(workspace_id, item).payload:
                if job.status == "cancelled":
                    item.status = "cancelled"
                else:
                    if not job.result and job.attempt_count:
                        item.status = (
                            "publishing" if job.status == "running" else "pending"
                        )
                        item.error_message = item.error_code = None
                    items[i] = PublicationView(**apply_result(item, job).model_dump())
                    if (
                        job.status == "pending"
                        and job.scheduled_at
                        and job.scheduled_at > datetime.now(UTC)
                    ):
                        items[i].scheduled_at = job.scheduled_at
                        items[i].status = "scheduled"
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


class PublishRequest(Revision):
    model_config = ConfigDict(extra="forbid")
    scheduled_at: AwareDatetime | None = None


@router.post("/posts/{post_id}/publish", status_code=202)
def publish(
    request: Request,
    workspace_id: str,
    post_id: DocumentId,
    owner: Owner,
    body: PublishRequest,
    config: Config,
) -> dict:
    when = body.scheduled_at.astimezone(UTC) if body.scheduled_at else None
    root = workspace(workspace_id)
    post, claimed = reserve(
        root,
        post_id,
        body.revision,
        config.mode,
        config.provider.publishing_enabled,
        when,
    )
    if post.original_schedule != when:
        raise HTTPException(409, "Revision already submitted with a different schedule")
    items = claimed or publications(root, post)
    submissions = [
        submission(workspace_id, item).model_copy(update={"scheduled_at": when})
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


class ScheduleVersion(BaseModel):
    model_config = ConfigDict(extra="forbid")
    generation: int = Field(ge=0)


class Reschedule(ScheduleVersion):
    scheduled_at: AwareDatetime


@router.get("/calendar")
def calendar(
    request: Request,
    workspace_id: str,
    owner: Owner,
    start: AwareDatetime,
    end: AwareDatetime,
) -> list[dict]:
    if not timedelta(0) < end - start <= timedelta(days=43):
        raise HTTPException(422, "Choose a range of up to 43 days")
    atlas: Atlas = request.app.state.atlas
    with atlas.connect() as db:
        rows = db.execute(
            """SELECT payload->>'publication_id' AS publication_id,scheduled_at,generation
            FROM atlas.jobs WHERE task='facebook.publish' AND payload->>'workspace_id'=%s
            AND status IN ('pending','queued') AND scheduled_at >= %s AND scheduled_at < %s
            ORDER BY scheduled_at,id""",
            (workspace_id, start, end),
        ).fetchall()
    root = workspace(workspace_id)
    entries = {}
    refs = [
        root.collection("publications").document(row["publication_id"]) for row in rows
    ]
    docs = {}
    for offset in range(0, len(refs), 100):
        docs.update(
            {
                snap.id: snap.to_dict()
                for snap in firestore.client().get_all(
                    refs[offset : offset + 100], timeout=8
                )
            }
        )
    for row in rows:
        item = docs.get(row["publication_id"])
        if not item:
            continue
        post_id = item["post_id"]
        entries[post_id] = {
            "post_id": post_id,
            "scheduled_at": row["scheduled_at"],
            "generation": row["generation"],
            "draft": item["content_snapshot"],
            "mode": item["mode"],
        }
    return list(entries.values())


def change(
    request: Request,
    workspace_id: str,
    post_id: str,
    generation: int,
    when: datetime | None,
):
    root = workspace(workspace_id)
    ref = root.collection("posts").document(post_id)
    post = load(ref)
    if post.status != "scheduled":
        raise HTTPException(409, "Post is no longer scheduled")
    items = publications(root, post)
    keys = [UUID(str(item.job_id)) for item in items]
    atlas: Atlas = request.app.state.atlas
    try:
        version = atlas.change_schedule(keys, generation, when)
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from None
    if not when:
        batch = firestore.client().batch()
        update = {"status": "cancelled", "updated_at": datetime.now(UTC)}
        batch.update(ref, update)
        for item in items:
            batch.update(root.collection("publications").document(item.id), update)
        batch.commit(timeout=8)
    return {
        "generation": version,
        "scheduled_at": when,
        "status": "scheduled" if when else "cancelled",
    }


@router.patch("/posts/{post_id}/schedule")
def reschedule(
    request: Request,
    workspace_id: str,
    post_id: DocumentId,
    owner: Owner,
    body: Reschedule,
):
    return change(
        request,
        workspace_id,
        post_id,
        body.generation,
        body.scheduled_at.astimezone(UTC),
    )


@router.post("/posts/{post_id}/cancel")
def cancel(
    request: Request,
    workspace_id: str,
    post_id: DocumentId,
    owner: Owner,
    body: ScheduleVersion,
):
    return change(request, workspace_id, post_id, body.generation, None)
