# Synthetic Atlas reliability run

From the repository root run `make setup` and then `bash tests/benchmark/run.sh`. Reserve loopback ports 25432 and 26379 for the isolated services. The script starts Postgres and Redis with a separate Compose project and starts host scheduler and Celery processes. The containers and named volumes remain available for inspection. Stop with the same Compose files and project name publish-benchmark. Do not point this test at an application broker. No Firebase or external provider is used.

The recorded host was WSL2, AMD Ryzen 5 PRO 4650G, 12 logical CPUs, 13.6 GiB visible RAM, Python 3.12.3, PostgreSQL 18 and Redis 8.6. Two Celery prefork children and four producer threads shared the host with other local stacks. The driver uses Atlas submission, Redis delivery, database claims and the scheduler. Simulated provider writes commit separately from job completion. The provider records every write and simulates duplicate notifications using a unique receipt. The signed HTTP handler is tested separately.

The default repeating sequence is success, transient rejection, rate limit, duplicate delivery and notification, lost response after writing, ambiguous outcome before writing, then two successes. LATENCY_MS defaults to 20. CASES accepts comma-separated names ok, transient, 429, duplicate, lost, ambiguous and outage. The outage case rejects every attempt. Backoff jitter and host contention vary across runs. SAMPLES and BURST override counts and TIER selects one rate. Reproduce the longer run with `TIER=1000000 SAMPLES=720 BURST=120 bash tests/benchmark/run.sh`.

## Results

Daily rates describe arrival spacing. These short samples include warmup and drain. The two lowest rates have too few observations for a meaningful tail estimate. The burst rows submit immediately. Start latency measures submission to first claim. Execution latency covers the last attempt. Raw JSON lines include p50, p95, p99, longest time to terminal for retried jobs, driver CPU and peak memory, cumulative PostgreSQL counters and Redis snapshots.

| Target per day | Mode | Jobs | Uncertain | Elapsed s | Start p95 ms | Execution p95 ms | Terminal/s |
|---:|---|---:|---:|---:|---:|---:|---:|
| 1000 | paced | 2 | 0 | 90.2 | 196 | 193 | 0.02 |
| 1000 | burst | 8 | 2 | 6.5 | 577 | 212 | 1.24 |
| 10000 | paced | 3 | 0 | 22.4 | 255 | 238 | 0.13 |
| 10000 | burst | 8 | 2 | 4.3 | 885 | 370 | 1.85 |
| 100000 | paced | 12 | 2 | 12.9 | 206 | 391 | 0.93 |
| 100000 | burst | 12 | 2 | 5.6 | 509 | 128 | 2.14 |
| 1000000 | paced | 120 | 30 | 19.3 | 3257 | 226 | 6.22 |
| 1000000 | burst | 120 | 30 | 16.9 | 8810 | 285 | 7.11 |
| 1000000 | extended paced | 720 | 180 | 151.8 | 59948 | 661 | 4.74 |
| 1000000 | extended burst | 120 | 30 | 15.4 | 6092 | 158 | 7.77 |

All 1,125 accepted jobs reached terminal states. There were 847 confirmed completions, 278 uncertain outcomes, zero missing confirmed effects and zero duplicate simulated writes. An uncertain outcome includes cases where the provider did write. The model does not guarantee external exactly-once execution. The outage option was outside this sample.

Across 32 docker stats snapshots during the first series, PostgreSQL peaked at 347% CPU across cores and 57.36 MiB, Redis at 2.42% and 11.46 MiB. The samples do not capture every instantaneous peak. No process profiling was enabled.

The 720-job sample submitted at about 11.56 jobs/s and finished at 4.74 jobs/s including drain. The two-worker setup fell behind. Delayed claims also crossed the 30-second dispatch deadline, allowing additional messages for queued jobs. Measure database connection cost, queue age and re-dispatch volume before tuning concurrency or adding pooling. No 24-hour soak or million-job capacity claim is implied.
