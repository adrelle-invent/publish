# Operating Publish

## Local observability

Run `make observe` after setup. This starts the emulator profile and the optional local Grafana LGTM container. Allow time for Grafana's first database migration. Open [Atlas operations](http://127.0.0.1:3300/d/atlas/atlas-operations). Use Explore with Tempo to inspect an HTTP request, dispatch, worker attempt, provider call and event delivery. The API returns X-Request-ID and spans carry the request or job identifier. The stored W3C parent preserves correlation across scheduled delivery and retries.

The dashboard uses five-minute rates and p95 durations in milliseconds. Utilization estimates active handler time relative to two configured worker slots. Change the denominator if concurrency changes. Missing series can mean no events or an unavailable exporter. Telemetry counters may include a rolled-back operation. Use PostgreSQL for exact counts. The optional container stores local telemetry and allows anonymous viewing. Keep it on loopback. Use an authenticated collector, encrypted transport, retention controls and restricted dashboard access outside local testing.

## Monitor and respond

Run `make monitor` from the repository root. A nonzero exit reports unavailable services, an API readiness failure, leases overdue by one minute, due jobs or undelivered outcomes waiting over five minutes, unknown results or failures in the last ten minutes. The sample systemd units in infra/ops assume /srv/publish and an existing publish service user with access to this Compose project. Adapt those values to the deployment. Install the pair under /etc/systemd/system, reload systemd and enable publish-monitor.timer. Forward failed service events from the journal to the operator's approved notification channel. The local drill sent no external notifications.

1. Inspect `make ps` and `make logs`. Check PostgreSQL connectivity, disk space, Redis, the scheduler, worker and projector before intervening.
2. Compare attempt numbers, lease expiry and event history. Restore unavailable dependencies and let dispatch and delivery resume. Never delete an active lease to force another send.
3. For uncertain writes inspect the actual Page and use the [review procedure](PUBLISHING.md#recovery-controls). Investigate expired credentials before replay. If a confirmed result is missing from Firestore, check the projector credentials and delivery backlog.
4. If throughput falls behind, measure oldest due age and attempt duration. See [benchmark limits](benchmarks/README.md) before changing concurrency.

## Backup and restore

Keep encrypted backups outside the repository and off the application host. Keep separate recovery copies of the application key, all active and retired social encryption keys, Firebase configuration and provider credentials in the deployment secret manager. An Atlas database alone cannot reconstruct Firestore snapshots or Storage objects.

1. Pause ingress and dispatch. Allow active workers to drain, then stop the projector and worker. Record the image digest, commit, Alembic revision and UTC cutoff. Capture coordinated Firestore exports, Firebase Auth exports and versioned private Storage objects using the authorized project backup tooling. Record their snapshot identifiers alongside the cutoff.
2. With Postgres running, use `bash infra/ops/postgres.sh backup /private/path/atlas.dump` with a new file path. Check the exit status and transfer only complete dumps into encrypted backup storage. Schedule at least daily snapshots and before migrations. A daily copy alone can lose up to a day of changes.
3. Run `bash infra/ops/postgres.sh verify /private/path/atlas.dump` on an isolated recovery host. It creates a fresh restore database and checks the outbox, attempts and revision. Record its printed name. The command retains that database for inspection. Keep the live database untouched.
4. For recovery, provision a fresh isolated stack. Restore with pg_restore into an empty database and restore the matching Firebase datasets and keys into an isolated project. Start with no outbound publishing or broker consumers. Validate memberships, Page credential decryption, media access and job counts. Reconcile all writes near or after the cutoff against provider evidence before enabling workers. An old snapshot may list a successful external post as pending.
5. Switch traffic only after validation. Use a fresh broker and let PostgreSQL reconstruct unclaimed dispatches. Preserve the old stack offline until the recovery is accepted. Record elapsed recovery time and any gaps. Only the PostgreSQL drill has been executed locally.

## Release and rollback

- Build from a reviewed commit and locked dependencies. Use one immutable backend image for migrations, API, scheduler, workers and projector. Serve the production web build from a TLS endpoint with same-origin API proxying. The development Vite service is for local use. Keep the database and broker private.
- Set APP_ENV=production, APP_DEBUG=false, a dedicated Firebase project and restricted Admin credentials. Remove emulator variables. Keep live Page publishing disabled until separate provider approval and verification. The live Compose overlay supplies credentials to the API, worker and projector. Keep all secrets out of the browser build, logs and image layers.
- Disable incoming writes and stop old scheduler and worker processes before migrations. Take a verified backup, run Alembic upgrade head once, check the revision, start the new services, then verify readiness, ownership isolation, history and monitoring before reopening traffic. Worker shutdown has 110 seconds for a task with a 95-second hard limit.
- On failure, stop ingress and dispatch, drain workers and preserve all attempt evidence. Roll back the image only if it understands the current schema and retry semantics. Otherwise use the verified recovery procedure. Never downgrade over pending retries or scheduled data. Reconcile external writes before re-enabling publishing.
- This run skipped live deployment. Hosted CI, live Firebase recovery, Meta approval, actual webhook subscription, off-host alerts and production traffic are unverified. Keep Atlas inside the application until production use has been evaluated.

## Security review

Nonlocal API requests check token revocation and disabled accounts. API docs are disabled outside local mode. Workspace operations require owner membership. Credential encryption binds a token to its document path. For rotation prepend a new independent 32-byte hex key to SOCIAL_CREDENTIAL_ENCRYPTION_KEY, retain older keys during migration and reconnect or re-encrypt all credentials before removing an old key. Preserve old keys for backup recovery.

The local production dependency scans used npm audit with dev dependencies omitted and pip-audit against the locked runtime export. npm reported no findings. pip-audit reported [CVE-2026-137940](https://github.com/advisories/GHSA-rr9w-vmjp-9cg9) for Pillow 13.0.0 with no fixed release listed in the scan. The affected ImageMath operations have no direct calls in the application. Recheck before release and upgrade when a fix is available. This scan did not assess base image packages.
