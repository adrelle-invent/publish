import pytest
from fastapi.testclient import TestClient

from publish.main import app


@pytest.mark.infrastructure
def test_live_dependencies() -> None:
    with TestClient(app) as client:
        assert client.get("/health/ready").status_code == 200
