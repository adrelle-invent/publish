from time import monotonic
from uuid import uuid4

import structlog
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from publish.atlas.telemetry import span

log = structlog.get_logger()


def configure_logging(debug: bool) -> None:
    structlog.configure(
        processors=[
            structlog.processors.add_log_level,
            structlog.processors.TimeStamper(fmt="iso"),
            structlog.dev.ConsoleRenderer(colors=False)
            if debug
            else structlog.processors.JSONRenderer(),
        ]
    )


class RequestLogging(BaseHTTPMiddleware):
    async def dispatch(
        self, request: Request, call_next: RequestResponseEndpoint
    ) -> Response:
        start = monotonic()
        request_id = uuid4().hex
        request.state.request_id = request_id
        try:
            with span("http", request_id=request_id, method=request.method) as current:
                response = await call_next(request)
                current.set_attribute(
                    "route", getattr(request.scope.get("route"), "path", "unmatched")
                )
                current.set_attribute("status", response.status_code)
        except Exception as error:  # noqa: BLE001 - redact unexpected errors at the HTTP boundary
            log.error(
                "http.request.failed",
                request_id=request_id,
                error_type=type(error).__name__,
            )

            response = JSONResponse(
                {"detail": "Internal server error"}, status_code=500
            )
        response.headers["Cache-Control"] = "private, no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Request-ID"] = request_id
        log.info(
            "http.request.completed",
            request_id=request_id,
            method=request.method,
            path=getattr(request.scope.get("route"), "path", "unmatched"),
            status_code=response.status_code,
            duration_ms=round((monotonic() - start) * 1000, 2),
            failed_checks=getattr(request.state, "failed_checks", []),
        )
        return response
