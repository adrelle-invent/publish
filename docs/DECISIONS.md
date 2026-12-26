# Decisions

- Keep one Python package and the existing Compose filename. Add execution processes only when a workload needs them.
- Keep npm and uv lockfiles. Use npm ci in Docker and local setup. Mount source separately so host dependencies cannot replace container dependencies.
- Use Fetch with cancellation and a Vite proxy. This keeps the browser on one origin and avoids a new HTTP client.
- Use loopback-only published development ports. PostgreSQL and Redis use named volumes. Redis AOF helps restart recovery. Execution authority remains in PostgreSQL.
- Keep Firebase behind a profile so basic work is independent of Java and emulator downloads.
- Remove the global 256 MiB development cap. Establish workload-specific limits from measurement before deployment.
- Manage the Atlas schema with Alembic.

## Milestone 1

- Use Firebase email/password and client-managed sessions. No custom password store or application refresh token.
- Run synchronous Firebase SDK operations in FastAPI synchronous dependencies and handlers, keeping blocking calls off the event loop.
- Create a single personal workspace per user. Store an explicit owner membership to support future collaboration. Defer invitations, additional roles and switching.
- Keep the emulator profile optional. Local authentication requires make up-full. Reject emulator configuration in staging and production. Revocation checks and email verification policy remain production hardening work.

## Milestone 2

- Use a stable account ID per workspace, mode and provider Page. Reconnecting replaces the grant without creating duplicate accounts.
- Keep OAuth state and pending grants in Firestore so callback processing survives an API restart. Require browser binding, user identity and workspace ownership before persistence.
- Use Fernet with a dedicated key ring. Bind each encrypted payload to its storage context. Keep provider secrets out of frontend responses.
- Limit discovery to Pages with explicit content tasks for selection. Defer publishing scopes and posting to Milestone 3.

## Milestone 3

- Use the post revision and target ID to identify a publication. Compare the draft's Firestore update time in an atomic write batch. This prevents duplicate dispatch and stale edits without competing read locks.
- Keep immutable submitted posts, private image references and one content snapshot per destination. A new draft is a separate operation.
- Limit each post to five Pages. Record explicit provider rejections separately from uncertain outcomes. Do not retry a provider write after an uncertain result.
- Require both an explicit deployment setting and granted permissions for live publishing. Default local tests to the simulated provider.

## Google authentication

Use Firebase GoogleAuthProvider and a popup on both authentication forms. Workspace identity remains the verified Firebase UID. No Google access tokens are stored by the application. Keep public web configuration separate from server credentials. The full local Compose profile forces emulator mode and the optional live override mounts Admin credentials into the API and worker.

## Milestone 4

- Use Psycopg 3 throughout. SQLAlchemy uses its async interface for health probes. Synchronous FastAPI handlers and prefork workers open short-lived Psycopg connections per Atlas transaction. This avoids sharing connections across forks and keeps resource management simple at the initial workload.
- Run Alembic as a one-shot service before the API and worker. Keep the Atlas registry, persistence and Celery adapter independent of business modules.
- Keep provider credentials and content in Firebase. Assign UUIDs during reservation so an interrupted request can reuse the same jobs. Suppress duplicate execution at claim time and disable automatic provider retries. Milestones 5–7 extend this with durable dispatch, leases and event delivery.

## Milestone 5

- Use PostgreSQL timestamps and a separate polling scheduler. This keeps long delays out of Redis and permits recovery after restarts. A busy queue may receive duplicate messages, which the existing claim guard suppresses.
- Store the original schedule separately from the current due time so a duplicate submission cannot undo an edit. Treat a post as one scheduling unit across all Pages. The first worker claim closes the edit window.
- Keep the scheduler independent of Firebase credentials and provider adapters. The scheduler sends only job IDs and never invokes a provider directly.

## Milestones 6–10

- Treat uncertain writes as a terminal review state. Only an owner can confirm an existing receipt or replay a known failure. Preserve the actor and decision in job history. Webhooks provide ordered evidence without inferring a job match from content.
- Keep the event subscriber in a separate process with PostgreSQL checkpoints. Keep polling for results. The Firestore copy is repairable and can lag the authoritative job.
- Use opt-in OTLP and explicit instrumentation. Avoid raw URLs, tokens, post bodies and exception messages in traces.
- Run benchmarks on separate PostgreSQL and Redis services with a simulated provider. The extended run showed queue growth at the top rate. Defer capacity claims and tuning until longer isolated measurements.
- Keep Atlas internal. Live deployment was excluded by the user, and production use remains a prerequisite for extraction.
