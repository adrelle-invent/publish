import pytest
from pydantic import SecretStr, ValidationError

from publish.config import Settings


def test_invalid_key() -> None:
    with pytest.raises(ValidationError, match="APP_KEY"):
        Settings(APP_KEY=SecretStr("short"), POSTGRES_PASSWORD=SecretStr("test"))


def test_secrets_hidden() -> None:
    settings = Settings(
        APP_KEY=SecretStr("s" * 32), POSTGRES_PASSWORD=SecretStr("hidden-password")
    )
    assert "s" * 32 not in repr(settings)
    assert "hidden-password" not in repr(settings)
