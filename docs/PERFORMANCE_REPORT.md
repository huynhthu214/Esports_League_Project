# Local microbenchmark
Run node benchmark.js from backend against the isolated SQL and Mongo EsportsV2_Test environment. Windows Node 24.13.0, SQL Server 2022 in local Docker, local MongoDB service. Nine synthetic SQL fixtures and twelve Mongo documents including orphan probes. Latest revised fixture, warm connections, one warm-up and 30 sequential reads per query. Timing includes client round trip. Median averages the middle pair and p95 uses nearest rank.

|Query|Median ms|p95 ms|
|---|---:|---:|
|SQL match primary key|4.203|6.768|
|SQL standings view by season|6.383|8.621|
|Mongo match_id lookup|0.430|1.076|

Mongo executionStats examined one key and one document. Tiny dataset, no load or baseline comparison. No inference about throughput or index speedup. Before/after indexing, comparisons, season aggregation and batch timing remain open.

## Route splitting
Node 24.13.0, Vite 8.0.1, local production build. Decimal kB from the build output.

|Artifact|Before|After|
|---|---:|---:|
|Entry JavaScript|962.20|198.51|
|Entry gzip|292.79|62.66|
|Deferred workbook library|included in entry|424.78|
|Player comparison and chart dependencies|included in entry|181.93|
|Portal route|included in entry|9.69|

The workbook is requested by the Excel action. The entry also preloads runtime and other shared modules. This is an entry file comparison, not total transfer size. No chunk warning in the verified build. Page load time and user-perceived latency were not benchmarked.
