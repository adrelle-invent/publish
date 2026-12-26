from contextlib import ExitStack

import httpx

from publish.accounts.flow import Connections
from publish.config import Settings
from publish.core.encryption import CredentialVault
from publish.core.firebase import emulator_app, firebase_app
from publish.integrations.facebook.adapter import Facebook
from publish.integrations.facebook.mock import MockFacebook


def resources(settings: Settings, stack: ExitStack) -> Connections | None:
    if settings.FIREBASE_EMULATOR_HOST:
        if settings.APP_ENV != "local" or settings.FIREBASE_PROJECT_ID:
            raise RuntimeError("Emulators require local mode without a live project")
        stack.enter_context(emulator_app(settings.FIREBASE_EMULATOR_HOST))
    elif settings.FIREBASE_PROJECT_ID:
        stack.enter_context(
            firebase_app(settings.FIREBASE_PROJECT_ID, settings.FIREBASE_STORAGE_BUCKET)
        )
    if settings.APP_ENV != "local" and (
        settings.APP_DEBUG or not settings.FIREBASE_PROJECT_ID
    ):
        raise ValueError(
            "A live project and debug disabled are required outside local development"
        )
    connections = None
    if settings.FACEBOOK_MODE != "disabled":
        key = settings.SOCIAL_CREDENTIAL_ENCRYPTION_KEY
        if not key or settings.APP_KEY.get_secret_value() in [
            v.strip() for v in key.get_secret_value().split(",")
        ]:
            raise ValueError("Configure a separate social credential key")
        if settings.FACEBOOK_MODE == "mock":
            if settings.APP_ENV != "local" or settings.FIREBASE_PROJECT_ID:
                raise ValueError("Mock accounts require local mode")
            provider = MockFacebook()
        else:
            if settings.FIREBASE_EMULATOR_HOST or not settings.FIREBASE_PROJECT_ID:
                raise ValueError(
                    "Live Facebook credentials require a live Firebase project"
                )
            provider = Facebook(settings, stack.enter_context(httpx.Client()))
        connections = Connections(
            settings.FACEBOOK_MODE,
            provider,
            CredentialVault(key.get_secret_value()),
        )
    return connections
