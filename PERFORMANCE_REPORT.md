# CAMPUS FIND — Performance & Concurrency Report

## 1. Local Controlled Concurrency Benchmarks
Measured directly using `apps/api/scripts/verify-live-system.ts` against a live Express.js process connected to persistent local PGlite PostgreSQL (`127.0.0.1:5432`) across `GET /api/v1/health`, `GET /api/v1/taxonomy/categories`, and `GET /api/v1/items?page=1&limit=18`:

| Concurrency Level | Total Requests | Succeeded | Failed | Error Rate | Min (ms) | p50 (ms) | p95 (ms) | Max (ms) | Throughput (req/s) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **50 concurrent users** | 250 | 250 | 0 | 0.00% | 2.9 | 14.3 | 33.7 | 42.0 | 1358.8 |
| **100 concurrent users** | 400 | 400 | 0 | 0.00% | 3.0 | 43.2 | 145.6 | 173.4 | 706.5 |

## 2. Observations & Bottlenecks
- Latency scales cleanly from 50 to 100 concurrent users with zero failed requests against indexed queries (`items(type, status)`, `items(reportedAt)`).
- Noticeable p95 increase from `33.7 ms` (50 VUs) to `145.6 ms` (100 VUs) reflects single-process local PGlite connection serialization (`connection_limit=1`). Production deployments using native PostgreSQL 16 + connection pooling + Redis caching will have different scaling characteristics.
- **500-user k6 staging benchmark (`infrastructure/load-tests/campus-find-k6.js`):** **Not Tested** yet because `k6` and staging PostgreSQL/Redis are not provisioned in this environment. Do not claim 500-user production capacity until k6 passes on staging.
