# Architecture

The React application fetches /api/health/ready through Vite. Only the health prefix is rewritten. A future same-origin production proxy must serve the same route.

FastAPI creates a SQLAlchemy async engine and Redis client during lifespan and releases them during shutdown. The optional Firebase Admin app is scoped to that lifecycle. GET /health/live only checks HTTP availability. GET /health/ready runs concurrent SELECT 1 and PING probes with two-second deadlines and returns 503 if either fails. Firebase is optional and checked separately by Compose.

Application logs use JSON by default and console output in debug mode. Request logs use route templates and generated X-Request-ID values. They omit query strings, bodies, credentials and raw exceptions. Compose disables Uvicorn access logs.

## Execution boundaries

Publish owns authentication, business rules, provider adapters and reconciliation. Firestore owns business records and Storage holds media. Atlas owns jobs, attempts and execution history in PostgreSQL. Redis delivers Celery messages. Workers and API share an image. Atlas must remain independent of FastAPI, Firebase and Publish modules.

Use idempotent submission and reconciliation across data stores. A provider timeout after a write can represent success. Reconcile before retrying ambiguous side effects. No exactly-once external guarantee is assumed.

## Identity and workspace ownership

The browser uses Firebase Auth for email/password registration, login, recovery and session restoration. It requests the current ID token for each API call and sends it as a bearer credential. The Vite proxy passes /api/v1/ through unchanged. The browser has no direct Firestore access.

FastAPI verifies identity through Firebase Admin, checks expiry and derives the data path from the verified UID. Missing or invalid identity produces 401. A disabled Firebase client on the API produces 503 for authenticated requests. Local emulator settings are restricted to the local environment.

| Method | Path under /api/v1 | Behavior |
| --- | --- | --- |
| POST | /auth/bootstrap | Create or refresh the caller's profile |
| GET | /users/me | Fetch the caller's provisioned profile |
| GET | /workspaces | List the caller's personal workspace |
| GET | /workspaces/{id} | Require both membership and ownership |
| PATCH | /workspaces/{id} | Rename with a trimmed name of 1–80 characters |

One Firestore transaction creates users/{uid}, workspaces/{id} and workspaces/{id}/members/{uid}. Concurrent requests read the same profile and converge on the stored default_workspace_id. Renames check the owner membership and owner_id in the same transaction as the write. Missing and inaccessible workspaces both return 404. Membership roles beyond owner and team operations are deferred.

## Account connections

The accounts routes require workspace ownership. The public callback consumes a matching browser-bound state in a Firestore transaction before provider calls. Only the initiating user can read or confirm the pending selection. The API separates safe account responses from encrypted grants.

| Location | Purpose |
| --- | --- |
| social_oauth/{state} | Short-lived authorization state or encrypted selection |
| workspaces/{id}/social_accounts/{account} | Page metadata, mode, status and check time |
| workspaces/{id}/social_credentials/{account} | Encrypted Page token bound to its document path |

Under /api/v1/workspaces/{id}/accounts, GET lists active connections, POST facebook/connect begins authorization, GET or DELETE facebook/pending reads or cancels selection, and POST facebook/confirm stores selected accounts. POST {account}/validate checks access. DELETE {account} disconnects. GET /api/v1/oauth/facebook/callback handles the provider redirect.

Provider network calls occur outside transactions. A validation write checks that the credential version is unchanged. Rate limits and outages preserve the previous status. The Facebook adapter and mock share the connection contract. Publishing remains separate.

## Posts and immediate publishing

The authenticated composer saves workspace-scoped drafts under workspaces/{id}/posts. A draft revision changes on every edit. Draft writes adjust media references transactionally. Media bytes stay in private Firebase Storage and Firestore holds metadata. The API checks owner access before draft, preview and history operations.

The immediate publishing service reads the draft and selected accounts. A conditional Firestore batch changes the draft to publishing and creates immutable content snapshots under workspaces/{id}/publications. The batch assigns a job UUID per Page. Concurrent submissions reuse these identifiers and the workspace-scoped idempotency keys. Provider calls run outside the batch. Each result and the aggregate post status are persisted together. Unknown outcomes require inspection.

The mock and live adapters use the same delivery interface. Live publishing requires explicit configuration and granted Page permissions. See [immediate publishing](PUBLISHING.md) for limits and failure behavior. Expired attempts follow the recovery rules below.

## Atlas core

The API submits one batch of registered facebook.publish jobs containing only workspace and publication IDs. The registry validates payloads before insertion and execution. A unique idempotency key identifies a logical job. Conflicting payloads abort the batch. Each database transition and its event commit together.

Celery carries a UUID on atlas.default with JSON serialization, late acknowledgments and prefetch one. A conditional update claims a pending or queued job and inserts the attempt in one transaction. A worker may win before the producer records dispatch. The producer cannot overwrite a running or terminal state. Provider I/O happens outside the database transaction. The worker commits the attempt and completed, failed or unknown outcome before projecting the result to Firestore. The broker holds no authoritative result state.

## Durable scheduling

Each job and its outbox row commit together. Scheduled jobs become eligible at their UTC due time. Immediate jobs still dispatch on submission, with a ten-second recovery delay. The scheduler polls PostgreSQL once per idle second, locks one due outbox row with FOR UPDATE SKIP LOCKED and advances its next delivery by 30 seconds before releasing the lock. Broker I/O happens after commit. An interrupted send, a lost message or a slow queue can cause repeated delivery until a worker atomically claims the job and removes the outbox row.

Schedule changes lock all Page jobs in UUID order. Every job must be unclaimed and match the caller's generation. Rescheduling increments the generation and moves the outbox deadlines. Cancellation removes the rows. Workers check the current due time and state on every delivery. A stale message cannot run a job early. The calendar reads PostgreSQL and loads matching snapshots from Firestore. A failed Firestore cancellation update may leave stale list entries while Atlas still prevents execution.

## Execution recovery

A worker owns the numbered attempt for a renewable 20-second lease. The heartbeat renews every five seconds, capped by a 90-second database deadline. A Celery process limit of 95 seconds bounds the task. PostgreSQL validates the lease, attempt and rate budgets before recording an irreversible operation. The live and mock budgets are separate, each allowing 300 reservations per minute and 60 per Page. These are local safeguards, independent of Meta quotas.

The scheduler scans expired leases. Before the external operation marker, expiry permits a bounded retry through the outbox. After the marker, expiry is uncertain and requires review. An expired worker cannot commit a late result. The marker precedes the provider call, so an interrupted preparation can conservatively require review. A lease cannot physically stop an in-flight external request.

## Durable outcomes

A trigger registers terminal, replay and reconciliation events for delivery in the transaction that records the decision. The projector reserves delivery with SKIP LOCKED, loads the current Atlas job and applies a per-publication event watermark in a Firestore transaction with the aggregate status. Delivery retries back off to five minutes. The delivery checkpoint advances only after the handler succeeds. A repeated event after a process crash is safe. PostgreSQL powers the results view while the Firestore projection catches up.

The HTTP trace parent is stored with each job and propagated in Celery headers. Execution, delivery and provider spans carry only selected attributes. The optional observability profile uses OpenTelemetry, Tempo, Prometheus and a provisioned Grafana dashboard. See [operations](OPERATIONS.md).
