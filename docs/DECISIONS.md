# Decisions

- Keep one Python package and the existing Compose filename. Add execution processes only when a workload needs them.
- Keep npm and uv lockfiles. Use npm ci in Docker and local setup. Mount source separately so host dependencies cannot replace container dependencies.
- Use Fetch with cancellation and a Vite proxy. This keeps the browser on one origin and avoids a new HTTP client.
- Use loopback-only published development ports. PostgreSQL and Redis use named volumes. Redis AOF helps restart recovery. Future execution authority remains in PostgreSQL.
- Keep Firebase behind a profile so basic work is independent of Java and emulator downloads.
- Remove the global 256 MiB development cap. Establish workload-specific limits from measurement before deployment.
- Defer schema tooling until the first Atlas schema. No execution or business tables exist in the application yet.
