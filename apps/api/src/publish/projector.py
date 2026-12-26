import logging
import signal
from contextlib import ExitStack
from threading import Event

from psycopg import Error

from publish.atlas.delivery import deliver_one
from publish.atlas.telemetry import setup
from publish.config import Settings
from publish.publishing.tasks import build_atlas, project
from publish.resources import resources


def main():
    setup("projector")
    stop = Event()
    for sig in (signal.SIGINT, signal.SIGTERM):
        signal.signal(sig, lambda *_: stop.set())
    settings = Settings.model_validate({})
    with ExitStack() as stack:
        atlas = build_atlas(settings, resources(settings, stack))
        while not stop.is_set():
            try:
                if (
                    settings.FIREBASE_EMULATOR_HOST or settings.FIREBASE_PROJECT_ID
                ) and deliver_one(atlas, "facebook.publish", project):
                    continue
            except Error:
                logging.getLogger(__name__).warning("Event database unavailable")
            stop.wait(1)


if __name__ == "__main__":
    main()
