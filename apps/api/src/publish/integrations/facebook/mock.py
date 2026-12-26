from urllib.parse import urlencode
from uuid import uuid4

from pydantic import SecretStr

from publish.integrations.base import (
    Failure,
    Grant,
    Message,
    ProviderError,
    UnknownOutcome,
)


class MockFacebook:
    publishing_enabled = True

    def __init__(self, failure: Failure | None = None):
        self.failure: Failure | None = failure

    def authorize(self, state: str) -> str:
        params = {"state": state, "code": "demo"}
        if self.failure == "denied":
            params = {"state": state, "error": "access_denied"}
        return "/api/v1/oauth/facebook/callback?" + urlencode(params)

    def discover(self, code: str) -> list[Grant]:
        if code != "demo" or self.failure == "denied":
            raise ProviderError("denied")
        if self.failure in ("rate_limited", "unavailable"):
            raise ProviderError(self.failure)
        return [
            Grant(
                id=str(i),
                can_publish=i != 3,
                name=name,
                tasks=["CREATE_CONTENT"] if i != 3 else ["ANALYZE"],
                access_token=SecretStr(f"demo-page-token-{i}"),
            )
            for i, name in enumerate(
                ["Studio Journal", "Field Notes", "Read-only Page"], 1
            )
        ]

    def validate(self, page_id: str, token: str) -> None:
        if self.failure:
            raise ProviderError(self.failure)
        if token != f"demo-page-token-{page_id}":
            raise ProviderError("revoked")

    def publish(self, page_id: str, token: str, message: Message) -> str:
        if self.failure == "unavailable":
            raise UnknownOutcome
        self.validate(page_id, token)
        return f"demo_{page_id}_{uuid4().hex}"
