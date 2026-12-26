from time import time
from unittest.mock import patch

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from publish.core.auth import CurrentIdentity


@pytest.mark.parametrize("expiry,code", [(0, 401), (int(time()) + 3600, 200)])
def test_bearer(expiry: int, code: int) -> None:
    api = FastAPI()
    api.state.firebase_enabled = True

    @api.get("/")
    def protected(identity: CurrentIdentity) -> str:
        return identity.uid

    client = TestClient(api)
    assert client.get("/").status_code == 401
    with patch(
        "publish.core.auth.auth.verify_id_token",
        return_value={"uid": "alice", "email": "a@example.org", "exp": expiry},
    ):
        response = client.get("/", headers={"Authorization": "Bearer test"})
        assert response.status_code == code


def test_emulator_rejected_outside_local_mode() -> None:
    from publish.config import Settings
    from publish.main import create_app

    settings = Settings.model_validate(
        {"APP_ENV": "production", "FIREBASE_EMULATOR_HOST": "localhost"}
    )
    with (
        pytest.raises(RuntimeError, match="Emulators require local mode"),
        TestClient(create_app(settings)),
    ):
        pass
