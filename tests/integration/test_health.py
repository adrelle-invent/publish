from unittest.mock import AsyncMock

import firebase_admin
import pytest
from fastapi.testclient import TestClient
from firebase_admin import storage

from publish.core import health
from publish.core.firebase import emulator_app
from publish.main import app


@pytest.mark.parametrize("failure", [None, "postgresql", "redis"])
def test_health(
    failure: str | None,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    with TestClient(app) as client:
        database = AsyncMock()
        redis = AsyncMock()
        if failure:
            {"postgresql": database, "redis": redis}[
                failure
            ].side_effect = TimeoutError("private-detail")
        monkeypatch.setattr(health, "ping_database", database)
        monkeypatch.setattr(app.state.redis, "ping", redis)
        assert client.get("/health/live").json() == {"status": "ok"}
        database.assert_not_called()
        redis.assert_not_called()
        response = client.get(
            "/health/ready?key=private-detail",
            headers={"Authorization": "private-detail"},
        )
        assert response.status_code == (503 if failure else 200)
        assert response.json() == {
            "status": "unavailable" if failure else "ready",
            "checks": {
                name: "unavailable" if name == failure else "ok"
                for name in ("redis", "postgresql")
            },
        }
        assert response.headers["x-request-id"]
        assert "private-detail" not in response.text + capsys.readouterr().out


def test_firebase_lifecycle() -> None:
    with emulator_app("localhost"):
        assert firebase_admin.get_app().project_id == "demo-publish"
        assert storage.bucket().client.api_endpoint == "http://localhost:9199"
    with pytest.raises(ValueError):
        firebase_admin.get_app()
