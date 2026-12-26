# AD. Publish API

Follow the [root setup](../../README.md) to initialize settings and data services. Run `uv run alembic upgrade head` against the local PostgreSQL database and start `uv run celery -A publish.worker:app worker --concurrency=2`, `uv run python -m publish.scheduler` and `uv run python -m publish.projector` in separate terminals for publishing. Run `uv run fastapi dev --port 3001` here for local reload. The ASGI entry point is `publish.main:app`.

Use `make up-full` for local authentication. Host processes require FIREBASE_EMULATOR_HOST=127.0.0.1. For an explicitly configured live project the Admin SDK uses FIREBASE_PROJECT_ID and application default credentials. Do not combine live and emulator configuration. Live deployment has not been tested.
