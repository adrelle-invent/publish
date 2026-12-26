#!/usr/bin/env bash
# Run from the repository root. Restore always creates a separate database.
set -euo pipefail
umask 077
compose=(docker compose --env-file .env --env-file apps/api/.env -f infra/docker-compose.yml)
pg() { "${compose[@]}" exec -T postgres "$@"; }
archive=${2:?Specify a private dump path outside the repository}
case "${1:-}" in
  backup)
    set -C
    pg pg_dump -U publish -Fc publish >"$archive"
    pg pg_restore -l <"$archive" >/dev/null
    ;;
  verify)
    db="restore_$(date -u +%Y%m%d%H%M%S)_$$"
    pg createdb -U publish "$db"
    echo "Checking isolated database $db"
    pg pg_restore -U publish -d "$db" --single-transaction --exit-on-error <"$archive"
    pg psql -X -U publish -d "$db" -v ON_ERROR_STOP=1 <<'SQL'
SELECT version_num FROM alembic_version;
SELECT status,count(*) FROM atlas.jobs GROUP BY status;
DO $$ BEGIN
  IF EXISTS (SELECT FROM atlas.jobs j LEFT JOIN atlas.outbox o ON o.job_id=j.id
    WHERE (j.status IN ('pending','queued')) <> (o.job_id IS NOT NULL))
    THEN RAISE EXCEPTION 'Dispatch invariant failed'; END IF;
  IF EXISTS (SELECT FROM atlas.jobs j WHERE attempt_count<>(SELECT count(*) FROM atlas.attempts WHERE job_id=j.id))
    THEN RAISE EXCEPTION 'Attempt invariant failed'; END IF;
END $$;
SQL
    ;;
  *) echo "Use backup or verify" >&2; exit 2 ;;
esac
