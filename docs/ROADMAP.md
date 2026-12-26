# Roadmap

| Milestone | Outcome |
| --- | --- |
| 0 | Complete — Local infrastructure, API health, web connectivity, tests and CI |
| 1 | Complete — Firebase sign-in, workspace membership and ownership checks |
| 2 | Facebook Page connection implemented and mock tested. Live verification pending |
| 3 | Immediate publishing implemented and mock tested. Live verification pending |
| 4 | Complete — Persistent Atlas jobs, claims, attempts, history and Celery dispatch |
| 5 | Complete — Scheduling, outbox, cancellation, calendar and rescheduling |
| 6 | Implemented and locally tested — Retry policy, leases, recovery, replay and provider reconciliation |
| 7 | Implemented and locally tested — Durable event delivery and Firestore synchronization |
| 8 | Verified locally — Tracing, metrics and dashboards |
| 9 | [Synthetic runs](benchmarks/README.md) completed. Top arrival rate exceeded sustained throughput |
| 10 | [Local readiness](OPERATIONS.md) and PostgreSQL restore verified. Live deployment excluded |

Review each milestone and obtain approval before implementation. Evaluate Atlas extraction after production use.
