from fastapi import APIRouter, HTTPException, Query

from publish.accounts.flow import Config
from publish.posts.models import DocumentId, Revision
from publish.posts.repository import listing, load, workspace
from publish.publishing.models import Publication
from publish.publishing.repository import publications
from publish.publishing.service import publish_now
from publish.workspaces.dependencies import Owner

router = APIRouter(prefix="/workspaces/{workspace_id}")


@router.get("/posts/{post_id}/publications")
def results(workspace_id: str, post_id: DocumentId, owner: Owner) -> list[Publication]:
    root = workspace(workspace_id)
    return publications(root, load(root.collection("posts").document(post_id)))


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


@router.post("/posts/{post_id}/publish")
def publish(
    workspace_id: str, post_id: DocumentId, owner: Owner, body: Revision, config: Config
) -> list[Publication]:
    return publish_now(workspace_id, post_id, body.revision, config)
