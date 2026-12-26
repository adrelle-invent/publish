from datetime import UTC, datetime

from google.cloud.firestore_v1 import Client, Transaction, transactional

from publish.core.auth import Identity
from publish.workspaces.models import Membership, Workspace


class User(Identity):
    default_workspace_id: str
    created_at: datetime
    updated_at: datetime


def bootstrap(db: Client, identity: Identity) -> User:
    user_ref = db.collection("users").document(identity.uid)
    workspace_ref = db.collection("workspaces").document()

    @transactional
    def provision(tx: Transaction) -> User:
        snapshot = user_ref.get(transaction=tx, timeout=5)
        now = datetime.now(UTC)
        if snapshot.exists:
            user = User.model_validate(snapshot.to_dict())
            if (
                user.model_dump(include=set(Identity.model_fields))
                != identity.model_dump()
            ):
                user = user.model_copy(
                    update={**identity.model_dump(), "updated_at": now}
                )
                tx.update(user_ref, user.model_dump())
            return user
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
        tx.create(user_ref, user.model_dump())
        tx.create(workspace_ref, workspace.model_dump())
        tx.create(
            workspace_ref.collection("members").document(identity.uid),
            member.model_dump(),
        )
        return user

    return provision(db.transaction(max_attempts=5))
