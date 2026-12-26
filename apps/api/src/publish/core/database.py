from sqlalchemy import URL, text
from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine

from publish.config import Settings


def create_database(settings: Settings) -> AsyncEngine:
    url = URL.create(
        "postgresql+asyncpg",
        username="publish",
        password=settings.POSTGRES_PASSWORD.get_secret_value(),
        host=settings.PG_HOST,
        port=settings.PG_PORT,
        database="publish",
    )
    return create_async_engine(
        url, pool_pre_ping=True, pool_timeout=2, connect_args={"timeout": 2}
    )


async def ping_database(engine: AsyncEngine) -> None:
    async with engine.connect() as conn:
        await conn.execute(text("SELECT 1"))
