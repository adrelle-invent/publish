from urllib.parse import parse_qs, urlsplit

import httpx
import pytest

from publish.config import Settings
from publish.integrations.base import ProviderError
from publish.integrations.facebook.oauth import FacebookOAuth


def config() -> Settings:
    return Settings.model_validate(
        {
            "FACEBOOK_APP_ID": "123",
            "FACEBOOK_APP_SECRET": "mock-client-secret",
            "FACEBOOK_REDIRECT_URI": "https://example.com/api/v1/oauth/facebook/callback",
        }
    )


def test_exchange() -> None:
    def handle(request: httpx.Request) -> httpx.Response:
        assert request.method == "POST"
        assert not request.url.query
        form = parse_qs(request.content.decode())
        return httpx.Response(
            200,
            json={
                "access_token": "long"
                if form.get("fb_exchange_token") == ["short"]
                else "short"
            },
        )

    with httpx.Client(transport=httpx.MockTransport(handle)) as client:
        oauth = FacebookOAuth(config(), client)
        url = oauth.authorize("nonce")
        assert "mock-client-secret" not in url
        assert parse_qs(urlsplit(url).query)["state"] == ["nonce"]
        assert oauth.exchange("code") == "long"


@pytest.mark.parametrize(
    "status,code,reason",
    [
        (429, 0, "rate_limited"),
        (503, 0, "unavailable"),
        (400, 190, "revoked"),
        (403, 200, "insufficient_permissions"),
    ],
)
def test_errors(status: int, code: int, reason: str) -> None:
    with httpx.Client(
        transport=httpx.MockTransport(
            lambda _: httpx.Response(
                status, json={"error": {"code": code, "message": "private"}}
            )
        )
    ) as client:
        with pytest.raises(ProviderError, match=reason) as error:
            FacebookOAuth(config(), client).exchange("code")
        assert "private" not in str(error.value)
