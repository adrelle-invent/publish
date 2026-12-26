from datetime import UTC, datetime

from google.api_core.exceptions import Aborted, Conflict, FailedPrecondition
from google.cloud.firestore_v1 import Client

from publish.core.auth import Identity
from publish.workspaces.models import Membership, Workspace


class User(Identity):
    default_workspace_id: str
    created_at: datetime
    updated_at: datetime


def bootstrap(db: Client, identity: Identity) -> User:
    user_ref = db.collection("users").document(identity.uid)
    workspace_ref = db.collection("workspaces").document()

    snapshot = user_ref.get(timeout=5)
    now = datetime.now(UTC)
    if snapshot.exists:
        user = User.model_validate(snapshot.to_dict())
        fields = identity.model_dump()
        if user.model_dump(include=set(Identity.model_fields)) != fields:
            changes = {**fields, "updated_at": now}
            user_ref.update(changes, timeout=5)
            return user.model_copy(update=changes)
        return user

    # Creating the user is the precondition for the whole write batch.
    batch = db.batch()
    user = User(
        **identity.model_dump(),
        default_workspace_id=workspace_ref.id,
        created_at=now,
        updated_at=now,
    )
    workspace = Workspace(
        id=workspace_ref.id,
        name="Personal workspace",
        owner_id=identity.uid,
        created_at=now,
        updated_at=now,
    )
    member = Membership(user_id=identity.uid, role="owner", created_at=now)
    batch.create(user_ref, user.model_dump())
    batch.create(workspace_ref, workspace.model_dump())
    batch.create(
        workspace_ref.collection("members").document(identity.uid),
        member.model_dump(),
    )
    try:
        batch.commit(timeout=8)
    except (Conflict, Aborted, FailedPrecondition):
        winner = user_ref.get(timeout=5)
        if not winner.exists:
            raise
        return User.model_validate(winner.to_dict())
    return user
