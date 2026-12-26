from redis.asyncio import Redis

from publish.config import Settings


def create_redis(settings: Settings) -> Redis:
    return Redis(
        host=settings.REDIS_HOST,
        port=settings.REDIS_PORT,
        socket_timeout=2,
        socket_connect_timeout=2,
    )
