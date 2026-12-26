from datetime import datetime
from typing import Literal

from pydantic import BaseModel

from publish.posts.models import Draft, Status

Outcome = Literal[
    "scheduled", "cancelled", "pending", "publishing", "published", "failed", "unknown"
]


class Publication(BaseModel):
    last_event: int = 0
    job_id: str | None = None
    id: str
    post_id: str
    post_revision: int
    account_id: str
    account_name: str
    provider: Literal["facebook"] = "facebook"
    mode: Literal["mock", "live"]
    content_snapshot: Draft
    status: Outcome = "pending"
    external_post_id: str | None = None
    external_post_url: str | None = None
    error_code: str | None = None
    error_message: str | None = None
    idempotency_key: str
    published_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


def aggregate(outcomes: list[Outcome]) -> Status:
    if "publishing" in outcomes or "pending" in outcomes:
        return "publishing"
    if outcomes and all(state == "cancelled" for state in outcomes):
        return "cancelled"
    if "unknown" in outcomes:
        return "unknown"
    if "published" not in outcomes:
        return "failed"
    return "partially_published" if "failed" in outcomes else "published"
