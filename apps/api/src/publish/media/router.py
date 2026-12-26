from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, Response, UploadFile
from firebase_admin import firestore, storage
from google.api_core.exceptions import NotFound
from google.cloud.firestore_v1 import Transaction, transactional
from google.cloud.storage.retry import DEFAULT_RETRY

from publish.media.service import MAX_SIZE, download, normalize
from publish.posts.models import DocumentId
from publish.posts.repository import workspace
from publish.workspaces.dependencies import Owner

router = APIRouter(prefix="/workspaces/{workspace_id}/media")


@router.post("", status_code=201)
def upload(workspace_id: str, owner: Owner, file: UploadFile) -> dict:
    raw, info = normalize(file.file.read(MAX_SIZE + 1))
    ref = workspace(workspace_id).collection("media").document()
    blob = storage.bucket().blob(ref.path)
    data = {**info, "id": ref.id, "uploaded_by": owner, "created_at": datetime.now(UTC)}
    ref.create(
        {**data, "storage_path": ref.path, "references": 0, "deleting": True}, timeout=5
    )
    blob.upload_from_string(
        raw,
        content_type=info["content_type"],
        timeout=10,
        retry=DEFAULT_RETRY.with_timeout(5),
    )
    ref.update({"deleting": False}, timeout=5)
    return data


@router.get("/{media_id}")
def preview(workspace_id: str, owner: Owner, media_id: DocumentId) -> Response:
    data = (
        workspace(workspace_id)
        .collection("media")
        .document(media_id)
        .get(timeout=5)
        .to_dict()
    )
    if not data or data["deleting"]:
        raise HTTPException(404, "Image unavailable")
    return Response(
        download(data),
        media_type=data["content_type"],
        headers={
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.delete("/{media_id}")
def remove(workspace_id: str, owner: Owner, media_id: DocumentId) -> Response:
    ref = workspace(workspace_id).collection("media").document(media_id)

    @transactional
    def mark(tx: Transaction) -> str:
        data = ref.get(transaction=tx, timeout=5).to_dict()
        if not data:
            raise HTTPException(404, "Image unavailable")
        if data["references"]:
            raise HTTPException(409, "Image in use")
        tx.update(ref, {"deleting": True})
        return data["storage_path"]

    path = mark(firestore.client().transaction())
    try:
        storage.bucket().blob(path).delete(
            timeout=10, retry=DEFAULT_RETRY.with_timeout(5)
        )
    except NotFound:
        pass
    ref.delete(timeout=5)
    return Response(status_code=204)
