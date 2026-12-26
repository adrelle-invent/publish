from typing import Annotated

from fastapi import Depends

from publish.core.auth import CurrentIdentity
from publish.workspaces.router import owned_workspace


def workspace_owner(identity: CurrentIdentity, workspace_id: str) -> str:
    owned_workspace(identity, workspace_id)
    return identity.uid


Owner = Annotated[str, Depends(workspace_owner)]
