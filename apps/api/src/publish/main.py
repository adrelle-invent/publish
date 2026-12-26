from collections.abc import AsyncIterator
from contextlib import AsyncExitStack, ExitStack, asynccontextmanager

from fastapi import FastAPI

from publish.accounts.flow import router as flow_router
from publish.accounts.router import router as accounts_router
from publish.atlas.telemetry import setup
from publish.config import Settings
from publish.core.database import create_database
from publish.core.health import router
from publish.core.logging import RequestLogging, configure_logging, log
from publish.core.redis import create_redis
from publish.media.router import router as media_router
from publish.posts.router import router as posts_router
from publish.publishing.review import router as review_router
from publish.publishing.router import router as publishing_router
from publish.publishing.tasks import build_atlas
from publish.resources import resources
from publish.users.router import router as users_router
from publish.workspaces.router import router as workspace_router


def create_app(settings: Settings) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        setup("api")
        configure_logging(settings.APP_DEBUG)
        async with AsyncExitStack() as stack:
            app.state.database = create_database(settings)
            stack.push_async_callback(app.state.database.dispose)
            app.state.redis = create_redis(settings)
            stack.push_async_callback(app.state.redis.aclose)
            app.state.check_revoked = settings.APP_ENV != "local"
            app.state.firebase_enabled = bool(
                settings.FIREBASE_PROJECT_ID or settings.FIREBASE_EMULATOR_HOST
            )
            app.state.connections = resources(
                settings, stack.enter_context(ExitStack())
            )
            app.state.atlas = build_atlas(settings, app.state.connections)
            app.state.webhook_token = settings.FACEBOOK_WEBHOOK_TOKEN
            app.state.webhook_secret = (
                settings.FACEBOOK_APP_SECRET
                if settings.FACEBOOK_MODE == "live"
                else None
            )
            log.info("app.started", environment=settings.APP_ENV)
            yield
        log.info("app.stopped")

    app = FastAPI(
        title=settings.APP_NAME,
        version=settings.APP_VERSION,
        lifespan=lifespan,
        openapi_url="/openapi.json" if settings.APP_ENV == "local" else None,
    )
    app.add_middleware(RequestLogging)
    app.include_router(router)
    app.include_router(users_router, prefix="/api/v1")
    app.include_router(workspace_router, prefix="/api/v1")
    app.include_router(flow_router, prefix="/api/v1")
    app.include_router(accounts_router, prefix="/api/v1")
    app.include_router(posts_router, prefix="/api/v1")
    app.include_router(publishing_router, prefix="/api/v1")
    app.include_router(review_router, prefix="/api/v1")
    app.include_router(media_router, prefix="/api/v1")
    return app


app = create_app(Settings.model_validate({}))
