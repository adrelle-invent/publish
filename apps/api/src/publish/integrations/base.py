from typing import Literal, Protocol

from pydantic import BaseModel, Field, SecretStr

Failure = Literal[
    "denied",
    "expired",
    "revoked",
    "insufficient_permissions",
    "rate_limited",
    "unavailable",
    "invalid_response",
    "too_many_pages",
]


class ProviderError(Exception):
    def __init__(self, reason: Failure, retry_after: int = 0):
        self.retry_after = retry_after
        self.reason = reason
        super().__init__(reason)


class Page(BaseModel):
    id: str = Field(pattern=r"^[0-9]{1,32}$")
    name: str = Field(min_length=1, max_length=512)
    tasks: list[str]

    @property
    def eligible(self) -> bool:
        return (
            "CREATE_CONTENT" in self.tasks
            or "PROFILE_PLUS_CREATE_CONTENT" in self.tasks
        )


class Grant(Page):
    can_publish: bool = False
    access_token: SecretStr = Field(min_length=1)


class UnknownOutcome(Exception):
    """The provider may have accepted the request."""


class Message(BaseModel):
    content: str
    link: str | None = None
    image: bytes | None = Field(default=None, repr=False)
    mime: str | None = None


class ConnectionProvider(Protocol):
    publishing_enabled: bool

    def publish(self, page_id: str, token: str, message: Message) -> str: ...
    def authorize(self, state: str) -> str: ...
    def discover(self, code: str) -> list[Grant]: ...
    def validate(self, page_id: str, token: str) -> None: ...
