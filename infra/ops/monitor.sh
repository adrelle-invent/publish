#!/usr/bin/env bash
# Exit nonzero for the host monitor. Output only component names and totals.
set -euo pipefail
compose=(docker compose --env-file .env --env-file apps/api/.env -f infra/docker-compose.yml)
running=$("${compose[@]}" ps --status running --services)
for name in api postgres redis scheduler worker projector; do
  grep -qx "$name" <<<"$running" || { echo "$name stopped" >&2; exit 1; }
done
"${compose[@]}" exec -T api curl -fsS --max-time 5 http://localhost:3001/health/ready >/dev/null
"${compose[@]}" exec -T postgres psql -X -U publish -d publish -v ON_ERROR_STOP=1 <<'SQL'
SET statement_timeout='5s';
DO $$ DECLARE
  expired int := (SELECT count(*) FROM atlas.jobs WHERE status='running' AND lease_until<now()-interval '1 minute');
  waiting int := (SELECT count(*) FROM atlas.jobs WHERE status IN ('pending','queued') AND greatest(created_at,scheduled_at,retry_at)<now()-interval '5 minutes');
  delayed int := (SELECT count(*) FROM atlas.deliveries d JOIN atlas.events e ON e.id=d.event_id JOIN atlas.jobs j ON j.id=e.job_id
     WHERE j.task='facebook.publish' AND d.delivered_at IS NULL AND e.created_at<now()-interval '5 minutes');
  uncertain int := (SELECT count(*) FROM atlas.jobs WHERE status='unknown');
  failures int := (SELECT count(*) FROM atlas.jobs WHERE status='failed' AND completed_at>now()-interval '10 minutes');
BEGIN
  IF expired+waiting+delayed+uncertain+failures>0 THEN
    RAISE EXCEPTION 'expired %, waiting %, delayed %, unknown %, failed %',expired,waiting,delayed,uncertain,failures;
  END IF;
END $$;
SQL
