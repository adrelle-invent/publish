from datetime import datetime
from typing import Annotated, Literal, Self

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, TypeAdapter, model_validator

DocumentId = Annotated[str, Field(pattern=r"^[a-zA-Z0-9_-]{1,150}$")]
Status = Literal[
    "draft",
    "scheduled",
    "cancelled",
    "publishing",
    "published",
    "partially_published",
    "failed",
    "unknown",
]


class Draft(BaseModel):
    model_config = ConfigDict(extra="forbid")
    content: str = Field(default="", max_length=60000)
    link_url: str | None = Field(default=None, max_length=2048)
    media_ids: list[DocumentId] = Field(default_factory=list, max_length=1)
    account_ids: list[DocumentId] = Field(default_factory=list, max_length=5)

    @model_validator(mode="after")
    def validate_fields(self) -> Self:
        if len(set(self.account_ids)) != len(self.account_ids):
            raise ValueError("Duplicate targets")
        if self.link_url is not None:
            url = TypeAdapter(HttpUrl).validate_python(self.link_url)
            if url.username or url.password or self.media_ids:
                raise ValueError("Use one public link or one image")
            self.link_url = str(url)
        return self


class Revision(BaseModel):
    revision: int = Field(ge=1)


class Edit(Revision):
    model_config = ConfigDict(extra="forbid")
    content: str | None = None
    link_url: str | None = None
    media_ids: list[DocumentId] | None = None
    account_ids: list[DocumentId] | None = None


class Post(Draft):
    id: str
    workspace_id: str
    created_by: str
    status: Status = "draft"
    revision: int = 1
    created_at: datetime
    updated_at: datetime
    original_schedule: datetime | None = None
    publication_ids: list[str] = Field(default_factory=list)
