import asyncio
from collections.abc import Awaitable, Callable
from typing import Literal

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel

from publish.core.database import ping_database

router = APIRouter(prefix="/health")


class Liveness(BaseModel):
    status: Literal["ok"] = "ok"


class Readiness(BaseModel):
    status: Literal["ready", "unavailable"]
    checks: dict[str, str]


@router.get("/live")
async def live() -> Liveness:
    return Liveness()


async def check(probe: Callable[[], Awaitable[object]]) -> str:
    try:
        async with asyncio.timeout(2):
            await probe()
        return "ok"
    except Exception:  # noqa: BLE001 - isolate dependency failures at the probe boundary
        return "unavailable"


@router.get("/ready", responses={503: {"model": Readiness}})
async def ready(request: Request, response: Response) -> Readiness:
    state = request.app.state
    postgres, redis = await asyncio.gather(
        check(lambda: ping_database(state.database)), check(state.redis.ping)
    )
    checks = {"postgresql": postgres, "redis": redis}
    if "unavailable" in checks.values():
        response.status_code = 503
        request.state.failed_checks = [k for k, v in checks.items() if v != "ok"]
        return Readiness(status="unavailable", checks=checks)
    return Readiness(status="ready", checks=checks)
