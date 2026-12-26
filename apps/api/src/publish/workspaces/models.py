from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class Workspace(BaseModel):
    id: str
    name: str
    owner_id: str
    created_at: datetime
    updated_at: datetime


class Membership(BaseModel):
    user_id: str
    role: Literal["owner"]
    created_at: datetime
