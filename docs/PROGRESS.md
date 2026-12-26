# Progress

## Milestone 0 — Project foundation

Implemented the development stack, health checks, client lifecycle, structured request logs, Vite connectivity screen, quality checks, workflow and setup documentation.

Local verification on 2026-12-26

- Ruff, Pyright, Oxlint, TypeScript and the Vite production build passed.
- Six isolated Python tests passed with 95% statement coverage. One live infrastructure test and four Vitest cases passed.
- All five Compose services became healthy in an isolated project. The Vite proxy returned 200. Chromium displayed ready, unavailable and recovered states.
- Stopping Redis produced readiness 503 and liveness 200. A probe row survived PostgreSQL container recreation. Readiness recovered.
- Firebase Admin reached local Auth, Firestore and Storage. A first anonymous Storage list went to the public endpoint and returned 404. Setting STORAGE_EMULATOR_HOST corrected routing. A regression test checks the SDK endpoint.
- Compose validation and actionlint passed. The hosted GitHub Actions workflow still needs its first run.

Authentication and workspace ownership follow in Milestone 1.

## Milestone 1 — Authentication and workspace ownership

Implemented email/password sign-up, sign-in, sign-out, password reset, client session restoration, bearer verification, transactional provisioning, owner authorization and workspace renaming. The Adrelle web interface keeps the service diagnostic at /status.

Local verification on 2026-12-26

- Nine isolated Python tests, three Firebase tests and one database/broker test passed. Combined backend statement coverage was 94%. Five frontend tests passed.
- Four parallel bootstrap requests returned one workspace. Cross-user reads and writes were denied. The emulator reset code changed the password and invalidated the old password for new sign-ins.
- All five services passed Compose health checks. Chromium verified redirect, registration, rename, reload, logout, reset request and re-login against the Docker stack. Inspected desktop login and mobile workspace screens.
- Ruff, Pyright, Oxlint, TypeScript, actionlint and the production web build passed. CI now starts the Firebase profile and exercises the emulator tests.

Verification used demo-publish locally. Live credentials, real reset email delivery and hosted Actions remain unverified. Only personal owner workspaces are supported. The next milestone is Facebook account connection after capability review and approval.

## Milestone 2 — Facebook Page connections

Implemented the Facebook adapter, simulated provider, OAuth state, encrypted Page credentials, connection management and Accounts UI. See [Facebook setup](FACEBOOK.md).

Local verification on 2026-12-26

- 33 Python tests passed with 92% combined statement coverage. Seven frontend tests passed. Ruff, Pyright, Oxlint, TypeScript and the production build passed.
- Firestore emulator tests covered state expiry, browser binding, callback replay, selection cancellation, cross-user access, duplicate confirmation, credential removal and disconnect during validation.
- All five Compose services were healthy. Chromium exercised the simulated provider from registration through Page selection, validation, reconnection, disconnection and cancellation. Checked the narrow screen layout.
- Live Meta OAuth, permission approval and real Page access remain unverified. No external posts were made. Hosted CI has not been run.

Milestone 3 requires approval and separate verification of publishing permissions before live posting.

## Milestone 3 — Immediate publishing

Implemented revision-checked drafts, private image uploads, text, link and photo delivery, per-Page snapshots and history. The composer supports up to five Pages. Overview shows recent activity and labels simulated posts. See [publishing setup and limitations](PUBLISHING.md).

Local verification

- 51 backend tests passed with 91% combined statement coverage. Eight frontend tests passed. Ruff, Pyright, Oxlint, TypeScript and the production build passed.
- Concurrent transactions initially caused intermittent errors during reservation. The conditional batch passed three repeated runs of the four contention and guard tests. A separate test verified that an intervening edit preserves the newer draft and prevents delivery.
- Chromium exercised draft editing and deletion, unsaved navigation, private previews, two-Page mock photo publication, link and text publishing, history and mobile layout. A published identifier survived an API restart.
- No live Facebook requests or public posts were made. Meta permissions and real provider behavior remain unverified. Hosted CI was not run.

## Google sign-in

Added Google sign-in and registration through Firebase, reuse of the existing workspace session and direct support for the web environment template. All 12 frontend tests, lint, type checks and production build passed. Chromium completed emulator Google login, profile bootstrap, reload, sign-out and registration with the same workspace. Email login and password recovery also passed. The live Compose override passed configuration validation using a placeholder credential path. No live Google account or Firebase Admin credential was used.

## Milestone 4 — Atlas core

Implemented Psycopg 3, Alembic, persistent jobs, task registration, Celery delivery, atomic claims, attempts and events. Immediate publishing now returns HTTP 202. Workspace owners can inspect each job and its history. The results page polls active jobs and offers manual refresh.

Local verification covered 35 unit tests, three infrastructure tests, 17 Firebase and publishing tests, 12 frontend tests, lint, type checks and a production web build. The isolated Firebase suite used temporary port substitutions to avoid the existing local stack. Verified migration upgrade, downgrade and upgrade, competing submissions and deliveries, unavailable PostgreSQL and Redis, missing projections and persistence across an API and worker rebuild. Chromium exercised two-Page photo delivery, the timeline, reload, history, mobile link publishing and draft deletion. All provider calls used mocks. Hosted CI and live services remain unverified.

Next is Milestone 5, durable scheduling and dispatch recovery, pending approval.

## Milestone 5 — Durable scheduling

Implemented per-Page due times, transactional outbox recovery, a standalone scheduler, workspace calendar, cancellation and rescheduling. A generation check and ordered database locks protect changes across all Pages until the first claim. The composer accepts local time, and results link future deliveries to the calendar.

Local verification passed 35 unit, five infrastructure, 19 Firebase and publishing, and 12 frontend tests. Ruff, Pyright, Oxlint, TypeScript, the production build and migration round trip passed. The isolated Firebase suite used temporary port substitutions. Four concurrent dispatchers selected one due delivery. A simulated lost message produced one execution after redelivery. Two mock Page jobs became overdue while the scheduler was stopped and both completed once after restart. Chromium verified creation, reload, cross-month rescheduling and mobile cancellation. Hosted CI and live publishing remain unverified.

Next is Milestone 6, reliability and failure recovery, pending approval. A worker crash after claim still requires manual review.

## Milestone 6 — Reliability

Added attempt deadlines, heartbeats, fenced writes, retry classification and delays, rate limits, recovery, replay, receipt review and webhook verification. Expired workers before and after a possible write, stale completions, conflicting decisions and duplicate notifications were tested. Provider behavior and signatures were exercised locally. Live Meta verification remains open.

## Milestone 7 — Events

Added durable delivery checkpoints and the projector. Verified failed subscriber redelivery, duplicate suppression, Atlas-backed results and mock multi-Page status updates. A Firestore reservation made before PostgreSQL acceptance still needs the same submission to be repeated after interruption.

## Milestone 8 — Observability

Verified the provisioned Grafana dashboard through its API, observed Atlas metrics in Prometheus and traces in Tempo. The trace unit test checked cross-process correlation and exception redaction. Anonymous viewer access is limited to the loopback development setup.

## Milestone 9 — Synthetic benchmarks

The four arrival rates and bursts plus an extended run produced 1,125 terminal outcomes, 278 uncertain outcomes and no observed duplicate writes. The 720-job run could not sustain the top target. See [results and conditions](benchmarks/README.md).

## Milestone 10 — Local readiness

Added nonlocal revocation checks and configuration guards, shutdown windows, database timeouts, a monitor and systemd timer templates. Restored a PostgreSQL dump into a separate database and verified all 71 jobs against dispatch and attempt invariants. The monitor flagged the injected failures. See [operations and release limitations](OPERATIONS.md) for the Pillow advisory and outstanding checks.

Final checks passed for 37 backend unit tests, nine infrastructure tests, 20 Firebase and publishing tests, 12 web tests, lint, type checks and production web build. The isolated Firebase suite substituted emulator ports. Concurrent first sign-in exposed transaction contention. A create-only write batch passed two focused runs and the full suite. Chromium verified mock photo and link publishing, multi-Page results, reload, history, draft deletion and mobile layout. Hosted CI and live services were not exercised. Live deployment was skipped at the user's request.
