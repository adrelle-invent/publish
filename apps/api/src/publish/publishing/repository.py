from datetime import UTC, datetime
from uuid import uuid4

from fastapi import HTTPException
from firebase_admin import firestore
from google.api_core.exceptions import Aborted, Conflict, FailedPrecondition
from google.cloud.firestore_v1 import DocumentReference, Transaction, transactional

from publish.posts.models import Draft, Post
from publish.posts.repository import load
from publish.publishing.models import Publication, aggregate


def reserve(
    root: DocumentReference,
    post_id: str,
    revision: int,
    mode: str,
    enabled: bool = True,
    scheduled_at: datetime | None = None,
) -> tuple[Post, list[Publication]]:
    """Only the batch that transitions this saved revision receives work."""
    ref = root.collection("posts").document(post_id)

    db = firestore.client()
    current = ref.get(timeout=5)
    if not current.exists:
        raise HTTPException(404, "Post unavailable")
    post = Post.model_validate(current.to_dict())
    if post.revision != revision:
        raise HTTPException(409, "Draft has changed")
    if post.status != "draft":
        return post, []
    if scheduled_at and scheduled_at <= datetime.now(UTC):
        raise HTTPException(422, "Choose a future time")
    if not enabled:
        raise HTTPException(409, "Publishing disabled")
    if not post.account_ids or not (
        post.content.strip() or post.link_url or post.media_ids
    ):
        raise HTTPException(422, "Select a Page and add content")
    snapshot = Draft.model_validate(post.model_dump(include=set(Draft.model_fields)))
    now = datetime.now(UTC)
    jobs = []
    for target in post.account_ids:
        account = (
            root.collection("social_accounts").document(target).get(timeout=5).to_dict()
        )
        if (
            not account
            or account["mode"] != mode
            or account["status"] != "connected"
            or "create_content" not in account["capabilities"]
            or (mode == "live" and "publish" not in account["capabilities"])
        ):
            raise HTTPException(
                409, "Reconnect the selected Pages with publishing access"
            )
        key = f"{post_id}_{revision}_{target}"
        jobs.append(
            Publication(
                id=key,
                job_id=str(uuid4()),
                post_id=post_id,
                post_revision=revision,
                account_id=target,
                account_name=account["name"],
                mode=account["mode"],
                content_snapshot=snapshot,
                idempotency_key=key,
                created_at=now,
                updated_at=now,
            )
        )
    post.publication_ids = [job.id for job in jobs]
    post.original_schedule = scheduled_at
    post.status = "scheduled" if scheduled_at else "publishing"
    post.updated_at = now
    # Atomically compare the saved version and create all targets without
    # upgrading competing read locks on the same draft.
    batch = db.batch()
    batch.update(
        ref,
        {
            "status": post.status,
            "original_schedule": scheduled_at,
            "updated_at": now,
            "publication_ids": post.publication_ids,
        },
        option=db.write_option(last_update_time=current.update_time),
    )
    for job in jobs:
        batch.create(root.collection("publications").document(job.id), job.model_dump())
    try:
        batch.commit(timeout=8)
    except (Conflict, FailedPrecondition, Aborted):
        winner = load(ref)
        if winner.revision == revision and winner.status != "draft":
            return winner, []
        raise HTTPException(409, "Draft changed during submission") from None
    return post, jobs


def publications(root: DocumentReference, post: Post) -> list[Publication]:
    return [
        Publication.model_validate(
            root.collection("publications").document(key).get(timeout=5).to_dict()
        )
        for key in post.publication_ids
    ]


def finish(root: DocumentReference, item: Publication) -> None:
    ref = root.collection("posts").document(item.post_id)

    @transactional
    def record(tx: Transaction) -> None:
        post = load(ref, tx)
        current = (
            root.collection("publications")
            .document(item.id)
            .get(transaction=tx, timeout=5)
            .to_dict()
            or {}
        )
        if item.last_event and current.get("last_event", 0) >= item.last_event:
            return
        states = []
        for key in post.publication_ids:
            row = root.collection("publications").document(key)
            if key == item.id:
                states.append(item.status)
            else:
                states.append(row.get(transaction=tx, timeout=5).get("status"))
        item.updated_at = datetime.now(UTC)
        tx.set(root.collection("publications").document(item.id), item.model_dump())
        tx.update(ref, {"status": aggregate(states), "updated_at": item.updated_at})

    record(firestore.client().transaction())
