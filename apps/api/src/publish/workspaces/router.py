from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from firebase_admin import firestore
from google.cloud.firestore_v1 import Transaction, transactional
from pydantic import BaseModel, ConfigDict, StringConstraints

from publish.core.auth import CurrentIdentity, Identity
from publish.users.router import me
from publish.users.service import User
from publish.workspaces.models import Workspace

router = APIRouter(prefix="/workspaces")


class Rename(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)
    ]


def owned_workspace(
    identity: Identity, workspace_id: str, change: Rename | None = None
) -> Workspace:
    db = firestore.client()
    ref = db.collection("workspaces").document(workspace_id)

    @transactional
    def access(tx: Transaction) -> Workspace:
        member = (
            ref.collection("members")
            .document(identity.uid)
            .get(transaction=tx, timeout=5)
            .to_dict()
            or {}
        )
        if member.get("user_id") != identity.uid or member.get("role") != "owner":
            raise HTTPException(404, "Workspace unavailable")
        data = ref.get(transaction=tx, timeout=5).to_dict()
        if not data or data.get("owner_id") != identity.uid:
            raise HTTPException(404, "Workspace unavailable")
        if change:
            updates = {"name": change.name, "updated_at": datetime.now(UTC)}
            tx.update(ref, updates)
            data.update(updates)
        return Workspace.model_validate(data)

    return access(db.transaction())


@router.get("")
def list_workspaces(
    identity: CurrentIdentity, user: Annotated[User, Depends(me)]
) -> list[Workspace]:
    return [owned_workspace(identity, user.default_workspace_id)]


@router.get("/{workspace_id}")
def get_workspace(workspace_id: str, identity: CurrentIdentity) -> Workspace:
    return owned_workspace(identity, workspace_id)


@router.patch("/{workspace_id}")
def rename_workspace(
    workspace_id: str, change: Rename, identity: CurrentIdentity
) -> Workspace:
    return owned_workspace(identity, workspace_id, change)
