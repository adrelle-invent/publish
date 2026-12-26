# Architecture

The React application fetches /api/health/ready through Vite. Only the health prefix is rewritten. A future same-origin production proxy must serve the same route.

FastAPI creates a SQLAlchemy async engine and Redis client during lifespan and releases them during shutdown. The optional Firebase Admin app is scoped to that lifecycle. GET /health/live only checks HTTP availability. GET /health/ready runs concurrent SELECT 1 and PING probes with two-second deadlines and returns 503 if either fails. Firebase is optional and checked separately by Compose.

Application logs use JSON by default and console output in debug mode. Request logs use route templates and generated X-Request-ID values. They omit query strings, bodies, credentials and raw exceptions. Compose disables Uvicorn access logs.

## Planned boundaries

Publish will own authentication, business rules, provider adapters and reconciliation. Firestore will own business records and Storage will hold media. Atlas will own jobs, attempts, retries and durable events in PostgreSQL. Redis will deliver Celery messages. Workers and API will share an image. Atlas must remain independent of FastAPI, Firebase and Publish modules.

Use idempotent submission and reconciliation across data stores. A provider timeout after a write can represent success. Reconcile before retrying ambiguous side effects. No exactly-once external guarantee is assumed.
