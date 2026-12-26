from sqlalchemy import URL, text
from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine

from publish.config import Settings


def database_url(settings: Settings) -> URL:
    return URL.create(
        "postgresql+psycopg",
        username="publish",
        password=settings.POSTGRES_PASSWORD.get_secret_value(),
        host=settings.PG_HOST,
        port=settings.PG_PORT,
        database="publish",
    )


def create_database(settings: Settings) -> AsyncEngine:
    return create_async_engine(
        database_url(settings),
        pool_pre_ping=True,
        pool_timeout=2,
        connect_args={"connect_timeout": 2},
    )


async def ping_database(engine: AsyncEngine) -> None:
    async with engine.connect() as conn:
        await conn.execute(text("SELECT 1"))
