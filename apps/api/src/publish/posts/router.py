from fastapi import APIRouter, Query, Response

from publish.posts.models import DocumentId, Draft, Edit, Post
from publish.posts.repository import listing, load, mutate, workspace
from publish.workspaces.dependencies import Owner

router = APIRouter(prefix="/workspaces/{workspace_id}/posts")


@router.post("", status_code=201)
def create(workspace_id: str, owner: Owner, draft: Draft) -> Post:
    return mutate(workspace_id, owner, draft=draft)


@router.get("")
def posts(
    workspace_id: str,
    owner: Owner,
    limit: int = Query(20, ge=1, le=50),
    cursor: DocumentId | None = None,
) -> dict:
    return listing(workspace(workspace_id), "posts", limit, cursor)


@router.get("/{post_id}")
def get(workspace_id: str, post_id: DocumentId, owner: Owner) -> Post:
    return load(workspace(workspace_id).collection("posts").document(post_id))


@router.patch("/{post_id}")
def update(workspace_id: str, post_id: DocumentId, owner: Owner, edit: Edit) -> Post:
    return mutate(workspace_id, owner, post_id=post_id, edit=edit)


@router.delete("/{post_id}")
def delete(
    workspace_id: str, post_id: DocumentId, owner: Owner, revision: int = Query(ge=1)
) -> Response:
    mutate(workspace_id, owner, post_id=post_id, delete_revision=revision)
    return Response(status_code=204)
