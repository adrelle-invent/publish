#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
export PG_PORT=25432 REDIS_PORT=26379 COMPOSE_PROJECT_NAME=publish-benchmark
export PG_HOST=127.0.0.1 REDIS_HOST=127.0.0.1
docker compose --env-file .env --env-file apps/api/.env -f infra/docker-compose.yml up -d --wait postgres redis
cd apps/api
export PATH="$PWD/.venv/bin:$PATH" PYTHONPATH="$PWD/../../tests/benchmark"
alembic upgrade head
celery -A synthetic:app worker --concurrency=2 --loglevel=WARNING >&2 &
worker=$!
python -m publish.scheduler >&2 &
scheduler=$!
trap 'kill "$worker" "$scheduler" 2>/dev/null || true; wait' EXIT
sleep 5
python ../../tests/benchmark/synthetic.py
