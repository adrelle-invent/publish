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


def test_discover_pages() -> None:
    from publish.integrations.facebook.adapter import Facebook

    def handle(request: httpx.Request) -> httpx.Response:
        if request.method == "POST":
            return httpx.Response(200, json={"access_token": "user"})
        assert request.url.host == "graph.facebook.com"
        assert "access_token=" not in str(request.url)
        if request.url.path.endswith("/me"):
            assert request.headers["Authorization"] == "Bearer page"
            return httpx.Response(200, json={"id": "1"})
        assert request.headers["Authorization"] == "Bearer user"
        if request.url.params.get("after") == "cursor":
            return httpx.Response(200, json={"data": []})
        return httpx.Response(
            200,
            json={
                "data": [
                    {
                        "id": "1",
                        "name": "First",
                        "tasks": ["CREATE_CONTENT"],
                        "access_token": "page",
                    }
                ],
                "paging": {
                    "next": "https://example.org",
                    "cursors": {"after": "cursor"},
                },
            },
        )

    with httpx.Client(transport=httpx.MockTransport(handle)) as client:
        adapter = Facebook(config(), client)
        pages = adapter.discover("code")
        assert len(pages) == 1 and pages[0].eligible
        adapter.validate("1", "page")
        with pytest.raises(ProviderError, match="revoked"):
            adapter.validate("2", "page")


def test_live_facebook_requires_live_firebase() -> None:
    from fastapi.testclient import TestClient
    from pydantic import SecretStr

    from publish.main import create_app

    live = config()
    live.FACEBOOK_MODE = "live"
    live.FIREBASE_PROJECT_ID = ""
    live.SOCIAL_CREDENTIAL_ENCRYPTION_KEY = SecretStr("ab" * 32)
    with (
        pytest.raises(ValueError, match="live Firebase project"),
        TestClient(create_app(live)),
    ):
        pass


@pytest.mark.parametrize("kind", ["text", "link", "image"])
def test_facebook_publish(kind: str) -> None:
    from publish.integrations.base import Message
    from publish.integrations.facebook.adapter import Facebook

    def handle(req: httpx.Request) -> httpx.Response:
        assert req.headers["authorization"] == "Bearer page-token"
        assert req.method == "POST" and not req.url.query
        if kind == "image":
            assert req.url.path.endswith("/photos") and b'name="source"' in req.content
            return httpx.Response(200, json={"post_id": "1_2", "id": "photo"})
        assert req.url.path.endswith("/feed")
        assert (b"link=" in req.content) == (kind == "link")
        assert b"message=hello" in req.content
        return httpx.Response(200, json={"id": "1_2"})

    with httpx.Client(transport=httpx.MockTransport(handle)) as client:
        adapter = Facebook(config(), client)
        message = Message(
            content="hello",
            link="https://example.org" if kind == "link" else None,
            image=b"image" if kind == "image" else None,
            mime="image/png",
        )
        with pytest.raises(ProviderError):
            adapter.publish("1", "page-token", message)
        adapter.publishing_enabled = True
        assert adapter.publish("1", "page-token", message) == "1_2"


@pytest.mark.parametrize("status", [200, 408, 503])
def test_ambiguous_post(status: int) -> None:
    from publish.integrations.base import Message, UnknownOutcome
    from publish.integrations.facebook.publishing import send

    with (
        httpx.Client(
            transport=httpx.MockTransport(lambda _: httpx.Response(status, json={}))
        ) as client,
        pytest.raises(UnknownOutcome),
    ):
        send(client, "v27.0", "1", "page", Message(content="hello"))


@pytest.mark.parametrize("approved", [False, True])
def test_requested_and_granted_publish_permission(approved: bool) -> None:
    from publish.integrations.facebook.adapter import Facebook

    def handle(req: httpx.Request) -> httpx.Response:
        if req.method == "POST":
            return httpx.Response(200, json={"access_token": "demo"})
        if req.url.path.endswith("/permissions"):
            grants = ["pages_read_engagement", "pages_show_list"]
            if approved:
                grants.append("pages_manage_posts")
            return httpx.Response(
                200,
                json={"data": [{"permission": p, "status": "granted"} for p in grants]},
            )
        return httpx.Response(
            200,
            json={
                "data": [
                    {
                        "id": "1",
                        "name": "Page",
                        "tasks": ["CREATE_CONTENT"],
                        "access_token": "token",
                    }
                ]
            },
        )

    with httpx.Client(transport=httpx.MockTransport(handle)) as client:
        settings = config()
        settings.FACEBOOK_PUBLISH_ENABLED = True
        adapter = Facebook(settings, client)
        assert "pages_manage_posts" in adapter.authorize("nonce")
        assert adapter.discover("code")[0].can_publish is approved
