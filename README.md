# AD. Publish

AD. Publish supports email/password authentication, personal workspaces and Facebook Page connections. Use [immediate publishing](docs/PUBLISHING.md) to save drafts, upload images and publish to connected Pages. Local publishing uses the mock adapter. Compose applies Alembic migrations and starts the Atlas scheduler, event projector and Celery worker alongside the API. See [job status and recovery](docs/PUBLISHING.md#failure-semantics).

See [operations](docs/OPERATIONS.md) for monitoring, restore drills and release safeguards, [recovery controls](docs/PUBLISHING.md#recovery-controls) for failed or uncertain posts, and [measured limits](docs/benchmarks/README.md) for the synthetic workload.

## Start locally

Install Docker with Compose v2, Make, OpenSSL, uv and Node 26.15.1 with npm. Run from the repository root.

```sh
make setup
make up-full
make ps
curl -fsS http://127.0.0.1:5173/api/health/ready
```

Open [the web app](http://127.0.0.1:5173) or [API docs](http://127.0.0.1:3001/docs).
For Google sign-in using a real Firebase project, see [Firebase sign-in and live Docker setup](apps/web/README.md#firebase-sign-in). The default full stack uses a simulated Google account chooser.
Choose **Create an account** with a test email and a password of at least six characters. Open **Settings** to rename the workspace. Refresh to verify persistence. Use **Account** to sign out. Password reset links appear in the local Firebase emulator logs instead of being emailed. Use only test credentials.

The [status screen](http://127.0.0.1:5173/status) remains public. For infrastructure-only work, `make up` leaves Firebase disabled. Use `make up-full` to enable authentication and rebuild both apps.

Setup installs locked dependencies, creates the root .env for Compose host ports and fills missing APP_KEY and POSTGRES_PASSWORD values in apps/api/.env. Keep both local. The API example lists additional options. The key requires 32 or more URL-safe characters. PostgreSQL initializes its password on first startup. Changing the file alone will not rotate an existing database password.

Use `make logs` to follow logs and `make down` to remove containers while retaining named volumes. Run `make up-full` after backend changes or dependency changes. Vite reloads frontend source automatically. `make build` builds the default images.

## Scheduled publishing

Choose **Schedule for later** in Compose. Use **Calendar** to reschedule or cancel all Pages for a post. See [scheduling and recovery](docs/PUBLISHING.md#scheduling) before upgrading an existing deployment. The scheduler picks up existing pending and queued Atlas jobs.

## Connect demo Pages

Run `make setup` again when upgrading from Milestone 1. It generates a separate credential encryption key and selects mock Facebook mode when those settings are absent. Run `make up-full`, sign in and open [Accounts](http://127.0.0.1:5173/accounts). Choose **Connect Facebook**, select one or both editable Pages and confirm. Use **Check access**, **Reconnect** or **Disconnect** on a saved Page. The demo makes no requests to Meta.

Read [Facebook setup and verification](docs/FACEBOOK.md) before enabling live mode.

## Run application processes on the host

After setup, stop any competing app containers and start only the data services.

```sh
docker compose --env-file .env --env-file apps/api/.env -f infra/docker-compose.yml --profile firebase up -d --wait postgres redis firebase
(cd apps/api && uv run alembic upgrade head)
# Run the scheduler, projector, worker, API and web server in separate terminals
(cd apps/api && uv run python -m publish.scheduler)
(cd apps/api && FIREBASE_EMULATOR_HOST=127.0.0.1 uv run python -m publish.projector)
(cd apps/api && FIREBASE_EMULATOR_HOST=127.0.0.1 uv run celery -A publish.worker:app worker --concurrency=2 --loglevel=INFO)
(cd apps/api && FIREBASE_EMULATOR_HOST=127.0.0.1 uv run fastapi dev --port 3001)
# In another terminal from the repository root
(cd apps/web && npm run dev)
```

PG_PORT and REDIS_PORT default to 5432 and 6379. For custom database ports, set them in apps/api/.env so both Compose and host processes see them. Compose uses internal ports between containers. Set API_TARGET for host Vite if FastAPI runs elsewhere. The default FastAPI CLI port is 8000, so keep the explicit port above.

## Firebase emulators

Use `make up-full` for the optional demo-publish project. Initial startup downloads emulator binaries. Open the [Emulator UI](http://127.0.0.1:4000). Auth listens on 9099, Firestore on 8080 and Storage on 9199. To start only the emulator container use the Compose command above with `--profile firebase up -d --wait firebase` after the file argument. Set FIREBASE_EMULATOR_HOST=127.0.0.1 for a host API. The Compose profile sets the container hostname automatically. Client storage and database rules deny access by default. Admin SDK initialization uses anonymous emulator credentials. No live project keys are needed.

## Verification

- `make check` runs lint, type checks, isolated tests and the web production build.
- `make auth-test` runs account provisioning, password recovery, OAuth lifecycle and cross-user authorization tests against the emulators. It creates disposable accounts.
- `make integration` exercises real PostgreSQL and Redis from the host after startup.
- `make test`, `make lint`, `make typecheck` and `make format` run narrower checks. Formatting uses Ruff on Python.
- CI runs these checks on pull requests and pushes to main, then exercises the container stack and Vite proxy.

If the UI reports a failure, check `make ps` and `curl -i http://127.0.0.1:3001/health/ready`. A 503 identifies unavailable services. If that request works, compare the proxied URL above and inspect web logs. If a port is occupied, stop the conflicting process or adjust the host ports before restarting.

See [architecture](docs/ARCHITECTURE.md), [decisions](docs/DECISIONS.md), [roadmap](docs/ROADMAP.md) and [progress](docs/PROGRESS.md).
