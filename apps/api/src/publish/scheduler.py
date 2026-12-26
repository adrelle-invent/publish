"""Dispatch due Atlas jobs until Compose requests shutdown."""

import logging
import signal
from functools import partial
from threading import Event

from psycopg import Error

from publish.atlas import Atlas
from publish.atlas.broker import celery_app, send
from publish.atlas.recovery import recover
from publish.atlas.telemetry import setup
from publish.config import Settings
from publish.core.database import connect_atlas


def main() -> None:
    setup("scheduler")
    stop = Event()
    for sig in (signal.SIGTERM, signal.SIGINT):
        signal.signal(sig, lambda *_: stop.set())
    settings = Settings.model_validate({})
    with celery_app(f"redis://{settings.REDIS_HOST}:{settings.REDIS_PORT}/0") as broker:
        atlas = Atlas(partial(connect_atlas, settings), partial(send, broker))
        while not stop.is_set():
            try:
                recover(atlas.connect)
                if atlas.dispatch_due():
                    continue
            except Error:
                logging.getLogger(__name__).warning("Atlas database unavailable")
            stop.wait(1)


if __name__ == "__main__":
    main()
