# v2.0.0 release check

|Check|Result|
|---|---|
|Frontend ESLint and Vite production build|PASS. Entry 198.51 kB|
|Backend unit tests|PASS. 11 passed, zero failed|
|Isolated database and browser group|SKIPPED in this run. Prior full results below apply to unchanged application logic|
|Compose configuration|PASS|
|Live readiness|UNVERIFIED. Docker Desktop Linux engine pipe unavailable and port 5173 unreachable. No service changes attempted|
|Hosted GitHub Actions|Unverified locally|

The following results were recorded before the release freeze.

# Portfolio release verification

**PASS** on Windows with Edge, Node 24, SQL Server in the dedicated esports-v2-test container, local MongoDB EsportsV2_Test and Python ODBC. The final invocation reported 12 tests passed, 0 failed, 0 skipped. The portfolio flow is nested inside the HTTP/database test. The earlier table below is retained as the initial checkpoint.

|Check|Result|Evidence|
|---|---|---|
|Frontend ESLint and Vite|PASS|No lint errors or oversized chunk warnings|
|Round robin|PASS|Unique single and return pair counts, odd-team byes and 32-team boundary|
|Bracket|PASS|Seed ordering, incomplete round guard, actual semifinal winners scheduled into final, blocked revocation after advancement|
|Match validation|PASS|Game totals, invalid counts, duration, MVP, winner, zero-death KDA|
|Authentication and authorization|PASS|Login, registration, FAN denial and redirect, admin navigation|
|Outbox and reconciliation|PASS|Injected delivery failure, admin retry, stale replay, missing and orphan documents, mismatch categories and cache rebuild|
|Browser portfolio|PASS|Four teams, 20 players, six league fixtures, admin result and FAN match detail, desktop and mobile|
|Exports|PASS|Read back filtered CSV and Excel and asserted one selected team|
|Compose|PASS|Validation, image builds, verified SQL backup, 007 applied, seven schema history rows, SQL and Mongo healthy|
|Process kill between delivery and acknowledgement|SKIPPED|Fault injection only|
|Full lifecycle, every role mutation and every export type|SKIPPED|Partial branch and table coverage|
|Remote CI|SKIPPED|Local preparation only|

**FAIL during development, resolved**. The browser initially targeted a hidden checkbox, then a date label instead of a button. The Excel-enabled run exceeded a short navigation timeout. The first game fixture incorrectly tripled assists. Updated selectors, timeout and fixture, then reran successfully.

For the release run, follow the Repeat instructions below and additionally set PORTFOLIO=1. In PowerShell use $env:PORTFOLIO='1'. In Bash prefix the test command with PORTFOLIO=1. The suite provisions players and supplementary playoff fixtures through the API, drives season, team, roster, round-robin preview and result forms in Edge, invokes the real worker tick and confirms the delivered projection. The synthetic screenshots are under screenshots/v2/. The demo Compose instance was stopped during these tests.

# Earlier verification checkpoint
Windows, Node 24.13, Vite 8.0.1, Edge via Playwright, local MongoDB, Linux SQL Server 2022 container, Python 3.10 and ODBC Driver 17. Synthetic random identifiers in EsportsV2_Test. Two original Node test groups passed with RUN_DB, RUN_BROWSER and RUN_PYTHON enabled. A failed-delivery log is expected. The matrix below maps acceptance scenarios to observed coverage. PASS applies only to the scope described.

|IDs|Status|Scope or reason|
|---|---|---|
|1–5|PASS|HTTP login, invalid password, FAN registration, elevation rejected, FAN write denied|
|6|SKIPPED|No private coach portal|
|7–10|PASS|Create season, duplicate and over-capacity registration rejected, conflicting fixture rejected|
|11|SKIPPED|Bracket absent|
|12–17|PASS|Roster valid, duplicate and unregistered team rejected. Concurrent transfers yield 200 and 409 with one history row|
|18–24|PASS|Series and winner checks, replay, correction, revocation, expected standings and SQL win counters|
|25|SKIPPED|No forced mid-commit database failure|
|26|PASS|Injected delivery exception after commit. Real Mongo recovery. No physical outage induced|
|27|SKIPPED|No forced crash between upsert and acknowledgement|
|28–31|PASS|Admin retry, replay, old revision fencing, synthetic orphan detection, standings rebuilt during writes|
|32–33|SKIPPED|Ten Python cache rows verified for one match. Multi-team aggregation and partial batch failure lack dedicated fixtures|
|34|SKIPPED|SQL migration history persisted on container restart. Full cross-store row persistence not asserted|
|35|PASS|Zero-death KDA|
|36–40|SKIPPED|HTTP smoke for player comparison and H2H only. No numerical comparison, no-data or export oracle|
|41–42|PASS|Unauthenticated redirect, ADMIN login and required fields|
|43|SKIPPED|Fixture loading observed. Error and empty states lack dedicated assertions|
|44–45|PASS|Desktop and mobile width, Edge navigation to an eligible fixture. Submission tested separately through HTTP|

The public result detail returned five players on the winning side after stale replay. Season check returned missing after simulated outage, then empty issues and standings after retry, replacement and revocation. An intentional orphan in test storage was detected and retained. These results refer to test fixtures only.

## Repeat
Stop the separate demo stack to free port 5173. Use local 127.0.0.1 SQL and a Mongo URI of the form mongodb://127.0.0.1:27017/EsportsV2_Test. Set SQL_DATABASE=EsportsV2_Test and the remaining backend variables in the shell. Use operator access on the test instance. Install both lockfiles and the Python requirements in SYNCHRONIZATION.md. Build frontend first. Use Edge on Windows or install Playwright Chromium on Linux. Run from backend after npm run migrate. Keep other workers off this test database.

PowerShell
```powershell
$env:RUN_DB='1'
$env:RUN_BROWSER='1'
$env:RUN_PYTHON='1'
npm.cmd test
```

Bash
```sh
RUN_DB=1 RUN_BROWSER=1 RUN_PYTHON=1 npm test
```

The suite retains synthetic records, including an orphan, and refreshes the screenshots. Without RUN_DB the integration group is skipped. Frontend lint and Vite build passed. The JavaScript bundle exceeds the 500 kB warning threshold. Compose config, Docker builds and HTTP database readiness passed locally. Hosted CI has not run.
