import redis.asyncio as aioredis
import structlog
from app.config import settings

logger = structlog.get_logger()
redis_client: aioredis.Redis | None = None


async def init_redis():
    global redis_client
    redis_client = aioredis.from_url(settings.REDIS_URL, decode_responses=True)
    await redis_client.ping()
    logger.info("Redis connected")


async def get_redis() -> aioredis.Redis:
    return redis_client


async def set_session(key: str, value: str, ttl: int = 3600):
    await redis_client.setex(f"session:{key}", ttl, value)


async def get_session(key: str) -> str | None:
    return await redis_client.get(f"session:{key}")


async def delete_session(key: str):
    await redis_client.delete(f"session:{key}")
