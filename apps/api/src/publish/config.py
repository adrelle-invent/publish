import re
from typing import Annotated, Literal

from pydantic import AfterValidator, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

APP_KEY_PATTERN = re.compile(r"^[A-Za-z0-9_-]{32,}$")


def validate_app_key(secret: SecretStr) -> SecretStr:
    raw = secret.get_secret_value()
    if not APP_KEY_PATTERN.fullmatch(raw):
        raise ValueError(
            "APP_KEY must be at least 32 URL-safe characters ([A-Za-z0-9_-])."
        )
    return secret


SecretAppKey = Annotated[SecretStr, AfterValidator(validate_app_key)]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=True,
        env_ignore_empty=True,
    )

    # Application
    APP_NAME: str = "AD. Publish"
    APP_VERSION: str = "0.1.0"
    APP_ENV: Literal["local", "staging", "production"] = "local"
    APP_DEBUG: bool = False
    APP_KEY: SecretAppKey

    POSTGRES_PASSWORD: SecretStr
    PG_HOST: str = "127.0.0.1"
    PG_PORT: int = 5432
    REDIS_HOST: str = "127.0.0.1"
    REDIS_PORT: int = 6379
    FIREBASE_EMULATOR_HOST: str = ""
    FIREBASE_PROJECT_ID: str = ""
    FIREBASE_STORAGE_BUCKET: str = ""

    SOCIAL_CREDENTIAL_ENCRYPTION_KEY: SecretStr | None = None
    FACEBOOK_PUBLISH_ENABLED: bool = False
    FACEBOOK_MODE: Literal["disabled", "mock", "live"] = "disabled"
    FACEBOOK_APP_ID: str = ""
    FACEBOOK_APP_SECRET: SecretStr | None = None
    FACEBOOK_WEBHOOK_TOKEN: SecretStr | None = None
    FACEBOOK_API_VERSION: str = "v27.0"
    FACEBOOK_REDIRECT_URI: str = ""
