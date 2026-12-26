from datetime import UTC, datetime

from fastapi import HTTPException
from firebase_admin import firestore
from google.cloud.firestore_v1 import (
    DocumentReference,
    Query,
    Transaction,
    transactional,
)
from pydantic import ValidationError

from publish.posts.models import Draft, Edit, Post


def workspace(workspace_id: str) -> DocumentReference:
    return firestore.client().collection("workspaces").document(workspace_id)


def listing(
    ref: DocumentReference, collection: str, limit: int, cursor: str | None
) -> dict:
    rows = ref.collection(collection)
    query = rows.order_by("created_at", direction=Query.DESCENDING)
    if cursor:
        snap = rows.document(cursor).get(timeout=5)
        if not snap.exists:
            raise HTTPException(400, "Invalid cursor")
        query = query.start_after(snap)
    result = list(query.limit(limit + 1).stream(timeout=8))
    return {
        "items": [r.to_dict() for r in result[:limit]],
        "next_cursor": result[limit - 1].id if len(result) > limit else None,
    }


def load(ref: DocumentReference, tx: Transaction | None = None) -> Post:
    data = ref.get(transaction=tx, timeout=5).to_dict()
    if not data:
        raise HTTPException(404, "Post unavailable")
    return Post.model_validate(data)


def mutate(
    workspace_id: str,
    uid: str,
    *,
    post_id: str | None = None,
    draft: Draft | None = None,
    edit: Edit | None = None,
    delete_revision: int | None = None,
) -> Post:
    root = workspace(workspace_id)
    ref = root.collection("posts").document(post_id)

    @transactional
    def write(tx: Transaction) -> Post:
        now = datetime.now(UTC)
        previous = []
        if draft is not None:
            post = Post(
                **draft.model_dump(),
                id=ref.id,
                workspace_id=workspace_id,
                created_by=uid,
                created_at=now,
                updated_at=now,
            )
        else:
            post = load(ref, tx)
            if post.status != "draft" or post.revision != (
                edit.revision if edit else delete_revision
            ):
                raise HTTPException(409, "Draft changed or already submitted")
            previous = post.media_ids
            if edit:
                try:
                    post = Post.model_validate(
                        {
                            **post.model_dump(),
                            **edit.model_dump(exclude_unset=True, exclude={"revision"}),
                            "updated_at": now,
                            "revision": post.revision + 1,
                        }
                    )
                except ValidationError:
                    raise HTTPException(422, "Invalid draft fields") from None
        if delete_revision is None:
            for target in post.account_ids:
                if (
                    not root.collection("social_accounts")
                    .document(target)
                    .get(transaction=tx, timeout=5)
                    .exists
                ):
                    raise HTTPException(422, "Unknown Page")
        current = [] if delete_revision else post.media_ids
        changes = []
        for media_id in set(previous) | set(current):
            media = root.collection("media").document(media_id)
            data = media.get(transaction=tx, timeout=5).to_dict()
            if not data or data.get("deleting"):
                raise HTTPException(422, "Unknown image")
            count = (
                data["references"]
                + int(media_id in current)
                - int(media_id in previous)
            )
            changes.append((media, count))
        for media, count in changes:
            tx.update(media, {"references": count})
        if delete_revision:
            tx.delete(ref)
        else:
            tx.set(ref, post.model_dump())
        return post

    return write(firestore.client().transaction())
