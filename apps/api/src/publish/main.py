from collections.abc import AsyncIterator
from contextlib import AsyncExitStack, asynccontextmanager

import httpx
from fastapi import FastAPI

from publish.accounts.flow import Connections
from publish.accounts.flow import router as flow_router
from publish.accounts.router import router as accounts_router
from publish.config import Settings
from publish.core.database import create_database
from publish.core.encryption import CredentialVault
from publish.core.firebase import emulator_app, firebase_app
from publish.core.health import router
from publish.core.logging import RequestLogging, configure_logging, log
from publish.core.redis import create_redis
from publish.integrations.facebook.adapter import Facebook
from publish.integrations.facebook.mock import MockFacebook
from publish.media.router import router as media_router
from publish.posts.router import router as posts_router
from publish.publishing.router import router as publishing_router
from publish.users.router import router as users_router
from publish.workspaces.router import router as workspace_router


def create_app(settings: Settings) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        configure_logging(settings.APP_DEBUG)
        async with AsyncExitStack() as stack:
            app.state.database = create_database(settings)
            stack.push_async_callback(app.state.database.dispose)
            app.state.redis = create_redis(settings)
            stack.push_async_callback(app.state.redis.aclose)
            if settings.FIREBASE_EMULATOR_HOST:
                if settings.APP_ENV != "local" or settings.FIREBASE_PROJECT_ID:
                    raise RuntimeError(
                        "Emulators require local mode without a live project"
                    )
                stack.enter_context(emulator_app(settings.FIREBASE_EMULATOR_HOST))
            elif settings.FIREBASE_PROJECT_ID:
                stack.enter_context(
                    firebase_app(
                        settings.FIREBASE_PROJECT_ID, settings.FIREBASE_STORAGE_BUCKET
                    )
                )
            app.state.firebase_enabled = bool(
                settings.FIREBASE_PROJECT_ID or settings.FIREBASE_EMULATOR_HOST
            )
            app.state.connections = None
            if settings.FACEBOOK_MODE != "disabled":
                key = settings.SOCIAL_CREDENTIAL_ENCRYPTION_KEY
                if (
                    not key
                    or key.get_secret_value() == settings.APP_KEY.get_secret_value()
                ):
                    raise ValueError("Configure a separate social credential key")
                if settings.FACEBOOK_MODE == "mock":
                    if settings.APP_ENV != "local" or settings.FIREBASE_PROJECT_ID:
                        raise ValueError("Mock accounts require local mode")
                    provider = MockFacebook()
                else:
                    if (
                        settings.FIREBASE_EMULATOR_HOST
                        or not settings.FIREBASE_PROJECT_ID
                    ):
                        raise ValueError(
                            "Live Facebook credentials require a live Firebase project"
                        )
                    provider = Facebook(settings, stack.enter_context(httpx.Client()))
                app.state.connections = Connections(
                    settings.FACEBOOK_MODE,
                    provider,
                    CredentialVault(key.get_secret_value()),
                )
            log.info("app.started", environment=settings.APP_ENV)
            yield
        log.info("app.stopped")

    app = FastAPI(
        title=settings.APP_NAME, version=settings.APP_VERSION, lifespan=lifespan
    )
    app.add_middleware(RequestLogging)
    app.include_router(router)
    app.include_router(users_router, prefix="/api/v1")
    app.include_router(workspace_router, prefix="/api/v1")
    app.include_router(flow_router, prefix="/api/v1")
    app.include_router(accounts_router, prefix="/api/v1")
    app.include_router(posts_router, prefix="/api/v1")
    app.include_router(publishing_router, prefix="/api/v1")
    app.include_router(media_router, prefix="/api/v1")
    return app


app = create_app(Settings.model_validate({}))
