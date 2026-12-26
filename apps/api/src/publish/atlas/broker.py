from uuid import UUID

from celery import Celery

from .telemetry import parent


def celery_app(url: str) -> Celery:
    app = Celery("atlas", broker=url)
    app.conf.update(
        task_default_queue="atlas.default",
        task_ignore_result=True,
        task_acks_late=True,
        worker_prefetch_multiplier=1,
        accept_content=["json"],
        task_serializer="json",
        task_publish_retry=False,
        broker_connection_timeout=2,
        broker_transport_options={
            "socket_connect_timeout": 2,
            "socket_timeout": 2,
            "max_retries": 0,
        },
    )
    return app


def send(app: Celery, key: UUID) -> None:
    app.send_task(
        "atlas.execute",
        args=[str(key)],
        headers={"traceparent": parent()},
        retry=False,
        ignore_result=True,
    )
