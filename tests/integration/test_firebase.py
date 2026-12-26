from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

import httpx
import pytest
from fastapi.testclient import TestClient
from firebase_admin import firestore

from publish.config import Settings
from publish.main import create_app

pytestmark = [pytest.mark.infrastructure, pytest.mark.firebase]


@pytest.fixture
def api() -> Iterator[TestClient]:
    settings = Settings.model_validate(
        {
            "FIREBASE_EMULATOR_HOST": "127.0.0.1",
            "FIREBASE_PROJECT_ID": "",
            "FACEBOOK_MODE": "mock",
            "SOCIAL_CREDENTIAL_ENCRYPTION_KEY": uuid4().hex + uuid4().hex,
            "APP_ENV": "local",
        }
    )
    with TestClient(create_app(settings)) as client:
        yield client


def register() -> dict[str, str]:
    response = httpx.post(
        "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-publish",
        json={
            "email": f"{uuid4()}@example.com",
            "password": uuid4().hex,
            "returnSecureToken": True,
        },
        timeout=10,
    )
    response.raise_for_status()
    return {"Authorization": "Bearer " + response.json()["idToken"]}


def test_concurrent_bootstrap(api: TestClient) -> None:
    headers = register()

    def submit(_: int) -> str:
        response = api.post("/api/v1/auth/bootstrap", headers=headers)
        assert response.status_code == 200, response.text
        return response.json()["default_workspace_id"]

    with ThreadPoolExecutor(max_workers=4) as pool:
        ids = set(pool.map(submit, range(4)))
    user = api.get("/api/v1/users/me", headers=headers).json()
    assert ids == {user["default_workspace_id"]}
    from google.cloud.firestore_v1.base_query import FieldFilter

    rows = (
        firestore.client()
        .collection("workspaces")
        .where(filter=FieldFilter("owner_id", "==", user["uid"]))
        .get()
    )
    assert len(rows) == 1


def test_ownership(api: TestClient) -> None:
    first, second = register(), register()
    url = "/api/v1/workspaces"
    for headers in (first, second):
        assert api.post("/api/v1/auth/bootstrap", headers=headers).status_code == 200
    rows = api.get(url, headers=first).json()
    assert len(rows) == 1
    target = url + "/" + rows[0]["id"]
    assert api.get(target).status_code == 401
    assert (
        api.get(target, headers={"Authorization": "Bearer invalid"}).status_code == 401
    )
    assert api.get(target, headers=second).status_code == 404
    assert api.patch(target, headers=second, json={"name": "Other"}).status_code == 404
    assert api.get(target, headers=first).json() == rows[0]
    assert api.patch(target, headers=first, json={"name": "   "}).status_code == 422
    assert (
        api.patch(
            target, headers=first, json={"name": "Mine", "owner_id": "someone"}
        ).status_code
        == 422
    )
    assert api.patch(target, headers=first, json={"name": " Mine "}).status_code == 200
    assert api.get(target, headers=first).json()["name"] == "Mine"
    assert api.get(url, headers=second).json()[0]["id"] != rows[0]["id"]


def test_password_reset(api: TestClient) -> None:
    email = f"{uuid4()}@example.com"
    with httpx.Client(base_url="http://127.0.0.1:9099", timeout=10) as client:

        def account(action: str, **fields: str) -> httpx.Response:
            return client.post(
                f"/identitytoolkit.googleapis.com/v1/accounts:{action}?key=demo-publish",
                json={**fields, "returnSecureToken": True},
            )

        original = uuid4().hex
        updated = uuid4().hex
        account("signUp", email=email, password=original).raise_for_status()
        account(
            "sendOobCode", email=email, requestType="PASSWORD_RESET"
        ).raise_for_status()
        codes = client.get("/emulator/v1/projects/demo-publish/oobCodes").json()[
            "oobCodes"
        ]
        code = next(item["oobCode"] for item in codes if item["email"] == email)
        account("resetPassword", oobCode=code, newPassword=updated).raise_for_status()
        assert (
            account("signInWithPassword", email=email, password=original).status_code
            == 400
        )
        signed = account("signInWithPassword", email=email, password=updated)
        signed.raise_for_status()
        headers = {"Authorization": "Bearer " + signed.json()["idToken"]}
        assert api.post("/api/v1/auth/bootstrap", headers=headers).status_code == 200


def connect(api: TestClient | httpx.Client, headers: dict[str, str]) -> str:
    profile = api.post("/api/v1/auth/bootstrap", headers=headers).json()
    return "/api/v1/workspaces/" + profile["default_workspace_id"] + "/accounts"


def test_oauth_flow(api: TestClient) -> None:
    headers = register()
    path = connect(api, headers) + "/facebook"
    url = api.post(path + "/connect", headers=headers).json()["url"]

    def redirect(uri: str) -> str:
        return api.get(uri, follow_redirects=False).headers["location"]

    assert redirect(url.replace("state=", "state=x")).endswith("error=expired")
    assert redirect(url) == "/accounts/facebook/select"
    assert redirect(url).endswith("error=expired")
    pages = api.get(path + "/pending", headers=headers)
    assert pages.status_code == 200
    assert "token" not in pages.text
    assert not pages.json()[-1]["eligible"]
    other = register()
    assert (
        api.get(connect(api, other) + "/facebook/pending", headers=other).status_code
        == 404
    )
    url = api.post(path + "/connect", headers=headers).json()["url"]
    assert redirect(url + "&error=access_denied").endswith("error=denied")
    assert redirect(url).endswith("error=expired")


def authorize(
    api: TestClient | httpx.Client, headers: dict[str, str], base: str
) -> None:
    url = api.post(base + "/facebook/connect", headers=headers).json()["url"]
    assert (
        api.get(url, follow_redirects=False).headers["location"]
        == "/accounts/facebook/select"
    )


def test_confirm(api: TestClient) -> None:
    headers = register()
    path = connect(api, headers)
    endpoint = path + "/facebook/confirm"
    for _ in range(2):
        authorize(api, headers, path)
        assert (
            api.post(endpoint, headers=headers, json={"page_ids": ["3"]}).status_code
            == 400
        )
        response = api.post(
            endpoint, headers=headers, json={"page_ids": ["1", "2", "2"]}
        )
        assert response.status_code == 200
        assert len(response.json()) == 2
        assert "token" not in response.text
        assert (
            api.post(endpoint, headers=headers, json={"page_ids": ["1"]}).status_code
            == 400
        )
    listing = api.get(path, headers=headers)
    assert len(listing.json()["accounts"]) == 2
    assert "ciphertext" not in listing.text
    workspace = path.split("/")[-2]
    rows = (
        firestore.client()
        .collection("workspaces")
        .document(workspace)
        .collection("social_credentials")
        .get()
    )
    assert len(rows) == 2 and all(
        "demo-page-token" not in str(r.to_dict()) for r in rows
    )
    authorize(api, headers, path)
    assert api.delete(path + "/facebook/pending", headers=headers).status_code == 200
    assert api.get(path + "/facebook/pending", headers=headers).status_code == 400


def test_validation_and_disconnect(api: TestClient) -> None:
    from unittest.mock import patch

    from publish.integrations.base import ProviderError
    from publish.integrations.facebook.mock import MockFacebook

    headers, other = register(), register()
    path = connect(api, headers)
    authorize(api, headers, path)
    result = api.post(
        path + "/facebook/confirm", headers=headers, json={"page_ids": ["1"]}
    )
    account = result.json()[0]["id"]
    url = path + "/" + account
    assert api.get(path, headers=other).status_code == 404
    assert api.post(url + "/validate", headers=other).status_code == 404
    assert api.delete(url, headers=other).status_code == 404
    assert api.post(url + "/validate", headers=headers).json()["last_validated_at"]
    with patch.object(
        MockFacebook, "validate", side_effect=ProviderError("rate_limited")
    ):
        assert api.post(url + "/validate", headers=headers).status_code == 429
    assert api.get(path, headers=headers).json()["accounts"][0]["status"] == "connected"
    with patch.object(MockFacebook, "validate", side_effect=ProviderError("expired")):
        assert (
            api.post(url + "/validate", headers=headers).json()["status"] == "expired"
        )
    assert api.delete(url, headers=headers).status_code == 200
    assert api.get(path, headers=headers).json()["accounts"] == []
    assert api.post(url + "/validate", headers=headers).status_code == 404
    credential = (
        firestore.client()
        .collection("workspaces")
        .document(path.split("/")[-2])
        .collection("social_credentials")
        .document(account)
    )
    assert not credential.get().exists


def test_callback_expires_and_requires_initiating_browser(api: TestClient) -> None:
    from datetime import UTC, datetime, timedelta
    from urllib.parse import parse_qs, urlsplit

    headers = register()
    path = connect(api, headers) + "/facebook"
    url = api.post(path + "/connect", headers=headers).json()["url"]
    state = parse_qs(urlsplit(url).query)["state"][0]
    ref = firestore.client().collection("social_oauth").document(state)
    cookies = api.cookies
    api.cookies = {}
    assert (
        api.get(url, follow_redirects=False)
        .headers["location"]
        .endswith("error=expired")
    )
    assert ref.get().get("phase") == "authorize"
    api.cookies = cookies
    ref.update({"expires_at": datetime.now(UTC) - timedelta(seconds=1)})
    assert (
        api.get(url, follow_redirects=False)
        .headers["location"]
        .endswith("error=expired")
    )
    assert api.get(path + "/pending", headers=headers).status_code == 400


def test_disconnect_during_validation(api: TestClient) -> None:
    from unittest.mock import patch

    from publish.integrations.facebook.mock import MockFacebook

    headers = register()
    path = connect(api, headers)
    authorize(api, headers, path)
    page = api.post(
        path + "/facebook/confirm", headers=headers, json={"page_ids": ["1"]}
    ).json()[0]
    url = path + "/" + page["id"]

    def remove(*args: object) -> None:
        assert api.delete(url, headers=headers).status_code == 200

    with patch.object(MockFacebook, "validate", side_effect=remove):
        assert api.post(url + "/validate", headers=headers).status_code == 409
    assert api.get(path, headers=headers).json()["accounts"] == []


def test_drafts(api: TestClient) -> None:
    headers = register()
    url = connect(api, headers).removesuffix("/accounts") + "/posts"
    response = api.post(url, headers=headers, json={"content": "First"})
    assert response.status_code == 201, response.text
    item = url + "/" + response.json()["id"]
    assert api.get(item, headers=register()).status_code == 404
    assert (
        api.patch(
            item, headers=headers, json={"revision": 1, "content": "Updated"}
        ).json()["revision"]
        == 2
    )
    assert (
        api.patch(
            item, headers=headers, json={"revision": 1, "content": "Stale"}
        ).status_code
        == 409
    )
    assert (
        api.post(url, headers=headers, json={"link_url": "javascript:bad"}).status_code
        == 422
    )
    api.post(url, headers=headers, json={"content": "Second"})
    cursor = api.get(url + "?limit=1", headers=headers).json()["next_cursor"]
    assert (
        api.get(url + "?cursor=" + cursor, headers=headers).json()["items"][0][
            "content"
        ]
        == "Updated"
    )
    assert api.delete(item + "?revision=2", headers=headers).status_code == 204
    assert api.get(item, headers=headers).status_code == 404


def test_private_media(api: TestClient) -> None:
    from io import BytesIO

    from PIL import Image

    headers = register()
    base = connect(api, headers).removesuffix("/accounts")
    out = BytesIO()
    Image.new("RGB", (8, 8), "red").save(out, "PNG")
    uploaded = api.post(
        base + "/media",
        headers=headers,
        files={"file": ("pic.png", out.getvalue(), "image/png")},
    )
    assert uploaded.status_code == 201, uploaded.text
    key = uploaded.json()["id"]
    url = base + "/media/" + key
    assert api.get(url, headers=register()).status_code == 404
    assert api.get(url, headers=headers).headers["content-type"] == "image/png"
    draft = api.post(base + "/posts", headers=headers, json={"media_ids": [key]}).json()
    assert api.delete(url, headers=headers).status_code == 409
    assert (
        api.delete(
            base + "/posts/" + draft["id"] + "?revision=1", headers=headers
        ).status_code
        == 204
    )
    assert api.delete(url, headers=headers).status_code == 204


def draft_targets(
    api: TestClient | httpx.Client,
) -> tuple[dict[str, str], str, list[str]]:
    headers = register()
    path = connect(api, headers)
    authorize(api, headers, path)
    accounts = api.post(
        path + "/facebook/confirm", headers=headers, json={"page_ids": ["1", "2"]}
    ).json()
    return headers, path.removesuffix("/accounts"), [row["id"] for row in accounts]


def test_reserve_revision(api: TestClient) -> None:
    from publish.posts.repository import workspace
    from publish.publishing.repository import reserve

    headers, base, targets = draft_targets(api)
    post = api.post(
        base + "/posts",
        headers=headers,
        json={"account_ids": targets, "content": "Original"},
    ).json()
    root = workspace(post["workspace_id"])

    def claim(_: int) -> int:
        return len(reserve(root, post["id"], 1, "mock")[1])

    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sorted(pool.map(claim, range(2))) == [0, 2]
    url = base + "/posts/" + post["id"]
    assert (
        api.patch(
            url, headers=headers, json={"revision": 1, "content": "Another"}
        ).status_code
        == 409
    )
    results = api.get(url + "/publications", headers=headers).json()
    assert len(results) == 2
    assert results[0]["content_snapshot"]["content"] == "Original"
    assert (
        api.get(
            base + "/publications/" + results[0]["id"], headers=register()
        ).status_code
        == 404
    )


@pytest.mark.parametrize("ambiguous", [False, True])
def test_immediate_publication(api: TestClient, ambiguous: bool) -> None:
    from unittest.mock import patch

    from publish.integrations.base import ProviderError, UnknownOutcome
    from publish.integrations.facebook.mock import MockFacebook

    headers, base, targets = draft_targets(api)
    post = api.post(
        base + "/posts",
        headers=headers,
        json={"content": "News", "account_ids": targets},
    ).json()
    url = base + "/posts/" + post["id"]

    def submit(_: int) -> int:
        return api.post(
            url + "/publish", headers=headers, json={"revision": 1}
        ).status_code

    assert (
        api.post(url + "/publish", headers=headers, json={"revision": 2}).status_code
        == 409
    )
    assert (
        api.post(url + "/publish", headers=register(), json={"revision": 1}).status_code
        == 404
    )
    from typing import Any
    from uuid import UUID

    from publish.publishing.tasks import project

    app: Any = api.app
    atlas = app.state.atlas
    with (
        patch.object(atlas, "dispatch"),
        patch.object(
            MockFacebook,
            "publish",
            side_effect=[
                "demo_123",
                UnknownOutcome() if ambiguous else ProviderError("expired"),
            ],
        ) as provider,
    ):
        with ThreadPoolExecutor(max_workers=3) as pool:
            assert list(pool.map(submit, range(3))) == [202, 202, 202]
        assert provider.call_count == 0
        items = api.get(url + "/publications", headers=headers).json()
        for item in items:
            key = UUID(item["job_id"])
            job = atlas.execute(key, "test")
            assert job
            project(job)
            path = base + "/jobs/" + str(key)
            assert api.get(path, headers=headers).json()["status"] == job.status
            assert api.get(path, headers=register()).status_code == 404
            assert len(api.get(path + "/attempts", headers=headers).json()) == 1
            assert (
                api.get(path + "/history", headers=headers).json()[-1]["event"]
                == "job." + job.status
            )
        assert submit(4) == 202
        assert provider.call_count == 2
    assert api.get(url, headers=headers).json()["status"] == (
        "unknown" if ambiguous else "partially_published"
    )
    results = api.get(url + "/publications", headers=headers).json()
    assert results[0]["external_post_id"] == "demo_123"
    assert results[1]["status"] == ("unknown" if ambiguous else "failed")
    assert len(api.get(base + "/publications", headers=headers).json()["items"]) == 2


def test_publish_guards(api: TestClient) -> None:
    from unittest.mock import patch

    from publish.integrations.facebook.mock import MockFacebook

    headers, base, targets = draft_targets(api)
    posts = base + "/posts"
    assert (
        api.post(posts, headers=headers, json={"account_ids": targets * 3}).status_code
        == 422
    )
    assert (
        api.post(
            posts, headers=headers, json={"account_ids": [targets[0], targets[0]]}
        ).status_code
        == 422
    )
    assert (
        api.post(posts, headers=headers, json={"media_ids": ["missing"]}).status_code
        == 422
    )
    assert (
        api.post(
            posts,
            headers=headers,
            json={"media_ids": ["a"], "link_url": "https://example.org"},
        ).status_code
        == 422
    )
    post = api.post(
        posts, headers=headers, json={"account_ids": targets, "content": "Live guard"}
    ).json()
    url = posts + "/" + post["id"]
    with patch.object(MockFacebook, "publishing_enabled", False):
        assert (
            api.post(
                url + "/publish", headers=headers, json={"revision": 1}
            ).status_code
            == 409
        )
        assert api.get(url, headers=headers).json()["status"] == "draft"
    api.delete(base + "/accounts/" + targets[0], headers=headers)
    assert (
        api.post(url + "/publish", headers=headers, json={"revision": 1}).status_code
        == 409
    )
    assert api.get(url + "/publications", headers=headers).json() == []


def test_edit_during_reservation_preserves_draft(api: TestClient) -> None:
    from unittest.mock import patch

    from google.cloud.firestore_v1.batch import WriteBatch

    from publish.integrations.facebook.mock import MockFacebook

    headers, base, targets = draft_targets(api)
    post = api.post(
        base + "/posts",
        headers=headers,
        json={"content": "Original", "account_ids": targets},
    ).json()
    url = base + "/posts/" + post["id"]
    commit = WriteBatch.commit

    def edit_then_commit(batch: WriteBatch, timeout: float) -> object:
        # Simulate a second editor saving after the publisher reads the draft.
        with patch.object(WriteBatch, "commit", commit):
            edit = api.patch(
                url, headers=headers, json={"revision": 1, "content": "Revised"}
            )
            assert edit.status_code == 200
        return commit(batch, timeout=timeout)

    with (
        patch.object(WriteBatch, "commit", edit_then_commit),
        patch.object(MockFacebook, "publish") as provider,
    ):
        response = api.post(url + "/publish", headers=headers, json={"revision": 1})
        assert response.status_code == 409
        provider.assert_not_called()
    saved = api.get(url, headers=headers).json()
    assert (saved["status"], saved["content"], saved["revision"]) == (
        "draft",
        "Revised",
        2,
    )
    assert api.get(base + "/publications", headers=headers).json()["items"] == []


@pytest.mark.parametrize("scheduled", [False, True])
def test_compose_worker(scheduled: bool) -> None:
    """Exercise real HTTP, Redis and prefork workers on the local mock stack."""
    import os
    import time
    from datetime import UTC, datetime, timedelta

    port = int(os.getenv("API_PORT", "3001"))
    with httpx.Client(base_url=f"http://127.0.0.1:{port}", timeout=15) as client:
        headers, base, targets = draft_targets(client)
        client.headers.update(headers)
        assert all(t.startswith("facebook_mock_") for t in targets)
        post = client.post(
            base + "/posts", json={"content": "Worker test", "account_ids": targets}
        ).json()
        path = base + "/posts/" + post["id"]

        due = datetime.now(UTC) + timedelta(seconds=5)
        body = {"revision": 1, "scheduled_at": due.isoformat() if scheduled else None}

        def submit():
            response = client.post(path + "/publish", json=body)
            assert response.status_code == 202
            return [item["job_id"] for item in response.json()["publications"]]

        ids = submit()
        assert len(set(ids)) == 2 and submit() == ids
        for _ in range(60):
            if client.get(path).json()["status"] == "published":
                break
            time.sleep(0.5)
        else:
            pytest.fail("Worker did not publish both mock targets")
        for key in ids:
            job = client.get(base + "/jobs/" + key).json()
            assert job["status"] == "completed" and job["attempt_count"] == 1
            if scheduled:
                assert datetime.fromisoformat(job["started_at"]) >= due
            assert job["result"]["data"]["external_post_id"].startswith("demo_")


def test_interrupted_submission_and_projection(api: TestClient) -> None:
    from functools import partial
    from typing import Any
    from unittest.mock import patch
    from uuid import UUID

    from psycopg import OperationalError

    from publish.atlas.broker import celery_app, send
    from publish.publishing.tasks import project

    headers, base, targets = draft_targets(api)
    post = api.post(
        base + "/posts",
        headers=headers,
        json={"account_ids": targets[:1], "content": "Recover"},
    ).json()
    path = base + "/posts/" + post["id"]
    app: Any = api.app
    atlas = app.state.atlas

    def submit():
        return api.post(path + "/publish", headers=headers, json={"revision": 1})

    with (
        patch.object(atlas, "connect", side_effect=OperationalError()),
        patch.object(atlas, "dispatch") as dispatch,
    ):
        assert submit().status_code == 503
        dispatch.assert_not_called()
    with (
        celery_app("redis://127.0.0.1:1/0") as offline,
        patch.object(atlas, "dispatch", partial(send, offline)),
    ):
        response = submit()
        assert response.status_code == 202
        key = UUID(response.json()["publications"][0]["job_id"])
        assert atlas.get_job(key).status == "pending"
    with patch.object(atlas, "dispatch") as dispatch:
        assert submit().json()["publications"][0]["job_id"] == str(key)
        dispatch.assert_called_once_with(key)
    job = atlas.execute(key, "test")
    assert job.status == "completed"
    assert api.get(path, headers=headers).json()["status"] == "publishing"
    results = api.get(path + "/publications", headers=headers).json()
    assert results[0]["status"] == "published"
    project(job)
    project(job)
    assert api.get(path, headers=headers).json()["status"] == "published"
    assert atlas.execute(key, "duplicate") is None


def test_schedule_management(api: TestClient):
    from datetime import UTC, datetime, timedelta

    headers, base, targets = draft_targets(api)
    other = register()
    post = api.post(
        base + "/posts",
        headers=headers,
        json={"content": "Later", "account_ids": targets},
    ).json()
    path = base + "/posts/" + post["id"]
    now = datetime.now(UTC)
    when = now + timedelta(days=1)

    def schedule(at):
        return api.post(
            path + "/publish", headers=headers, json={"revision": 1, "scheduled_at": at}
        )

    assert schedule(now.isoformat()).status_code == 422
    assert schedule("2030-01-01T10:00:00").status_code == 422
    accepted = schedule(when.isoformat())
    assert accepted.status_code == 202 and accepted.json()["status"] == "scheduled"
    assert (
        schedule(when.isoformat()).json()["publications"]
        == accepted.json()["publications"]
    )
    assert schedule((when + timedelta(days=1)).isoformat()).status_code == 409
    params = {"start": now.isoformat(), "end": (now + timedelta(days=3)).isoformat()}

    def entries():
        return api.get(base + "/calendar", headers=headers, params=params).json()

    assert api.get(base + "/calendar", headers=other, params=params).status_code == 404
    assert len(entries()) == 1 and entries()[0]["generation"] == 0
    preview = api.get(path + "/publications", headers=headers).json()
    assert all(
        item["status"] == "scheduled"
        and datetime.fromisoformat(item["scheduled_at"]) == when
        for item in preview
    )
    later = when + timedelta(hours=3)
    assert (
        api.patch(
            path + "/schedule",
            headers=headers,
            json={"generation": 0, "scheduled_at": later.isoformat()},
        ).status_code
        == 200
    )
    assert datetime.fromisoformat(entries()[0]["scheduled_at"]) == later
    assert (
        api.post(path + "/cancel", headers=headers, json={"generation": 0}).status_code
        == 409
    )
    assert (
        api.post(path + "/cancel", headers=other, json={"generation": 1}).status_code
        == 404
    )
    assert (
        api.post(path + "/cancel", headers=headers, json={"generation": 1}).status_code
        == 200
    )
    assert not entries()
    assert api.get(path, headers=headers).json()["status"] == "cancelled"
    for item in accepted.json()["publications"]:
        assert (
            api.get(base + "/jobs/" + item["job_id"], headers=headers).json()["status"]
            == "cancelled"
        )


def test_webhook_signature(api: TestClient):
    import hmac
    import json
    from typing import Any

    from pydantic import SecretStr

    app: Any = api.app
    secret = uuid4().hex
    app.state.webhook_secret = SecretStr(secret)
    app.state.webhook_token = SecretStr(uuid4().hex)
    path = "/api/v1/webhooks/facebook"
    assert api.get(path).status_code == 403
    assert (
        api.get(
            path,
            params={
                "hub.mode": "subscribe",
                "hub.verify_token": app.state.webhook_token.get_secret_value(),
                "hub.challenge": "abc",
            },
        ).text
        == "abc"
    )
    page = str(uuid4().int)[:18]
    raw = json.dumps(
        {
            "entry": [
                {
                    "id": page,
                    "time": 20,
                    "changes": [
                        {
                            "field": "feed",
                            "value": {"post_id": page + "_1", "verb": "add"},
                        }
                    ],
                }
            ]
        }
    ).encode()
    headers = {
        "x-hub-signature-256": "sha256="
        + hmac.digest(secret.encode(), raw, "sha256").hex()
    }
    assert api.post(path, content=raw + b" ", headers=headers).status_code == 403
    for _ in range(2):
        assert api.post(path, content=raw, headers=headers).status_code == 200
    with app.state.atlas.connect() as db:
        assert (
            len(
                db.execute(
                    "SELECT FROM facebook_notifications WHERE page=%s", (page,)
                ).fetchall()
            )
            == 1
        )
