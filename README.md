# Esports League Hub 2.0

**Multi-Database Tournament Management & Analytics Platform**

## Project overview

A local tournament management and analytics portfolio project built with React, Vite, Express, SQL Server and MongoDB. The v2.0.0 baseline focuses on match consistency, recovery and inspection of analytical data.

![Data Management Center](docs/screenshots/v2/data-management.png)

## Key features

- Browse tournaments, scheduled fixtures, match results, playoff brackets, standings and team and player profiles.
- Register teams, manage rosters and transfers, preview round-robin schedules and publish a playoff round from confirmed winners.
- Record a series or individual game lines, MVP and duration. Correct or revoke results under revision checks.
- View delivery attempts and audit logs. Check season integrity, retry failed deliveries and rebuild season statistics after confirmation.
- Filter dashboard metrics and export shared report tables to CSV or Excel. Match prediction is a weighted heuristic.

## Technology stack

|Layer|Technologies|
|---|---|
|Interface|React, Vite, Tailwind CSS, React Router, Axios, Chart.js, SheetJS|
|API and jobs|Node.js 24, Express, JWT, bcrypt, mssql, MongoDB native driver|
|Data|SQL Server 2022, MongoDB, Python with PyMongo and pyodbc|
|Delivery and checks|Docker Compose, Nginx, GitHub Actions workflow, Node test runner, Playwright|

## System architecture

```mermaid
flowchart LR
 UI[React via Nginx] --> API[Express]
 API --> SQL[(SQL Server)]
 SQL --> Worker[Transactional Outbox worker]
 Worker --> Mongo[(MongoDB)]
 API --> Mongo
 Mongo --> Cache[Season rebuild]
 Cache --> SQL
```

### SQL Server and MongoDB responsibilities

SQL Server owns identities, scheduling, eligibility and official results.

### Transactional Outbox

One SQL transaction writes a revision, standings, audit row and outbox event. MongoDB serves flexible player and game documents. A leased worker applies newer revisions only. There is a temporary consistency gap between the commits. The public season dashboard omits player lines for unmatched revisions.

### Synchronization and data reconciliation

Reconciliation compares SQL matches, analytical documents, standings and cached season totals. Administrators can rebuild a selected season after resolving document errors. Orphans are retained for investigation.

[Architecture](docs/ARCHITECTURE.md) · [API](docs/API.md) · [Rules](docs/BUSINESS_RULES.md) · [Recovery](docs/SYNCHRONIZATION.md)

## Tournament management

An administrator registers teams and validates five-player lineups before activation. Round robin supports return legs and odd team counts. Single elimination takes 2, 4, 8, 16 or 32 seeds. Publishing a later round locks the preceding results.

## Data Management Center

Open [Data Management Center](http://localhost:5173/admin/data-management) as ADMIN to inspect SQL Server and MongoDB counts, delivery attempts and audit logs. Run a season check before rebuilding standings and the player cache. Document mismatches block rebuilds. Failed jobs can be retried after connectivity returns.

## Screenshots

Captured in Edge using isolated synthetic fixtures. The demo database starts without these records.

|Portal|Administration|Analysis|
|---|---|---|
|[![Home](docs/screenshots/v2/home.png)](docs/screenshots/v2/home.png)|[![Console](docs/screenshots/v2/admin-dashboard.png)](docs/screenshots/v2/admin-dashboard.png)|[![Dashboard](docs/screenshots/v2/analyst-dashboard.png)](docs/screenshots/v2/analyst-dashboard.png)|
|[![Tournament](docs/screenshots/v2/tournament.png)](docs/screenshots/v2/tournament.png)|[![Match Center](docs/screenshots/v2/match-center.png)](docs/screenshots/v2/match-center.png)|[![Comparison](docs/screenshots/v2/player-comparison.png)](docs/screenshots/v2/player-comparison.png)|
|[![Playoffs](docs/screenshots/v2/tournament-bracket.png)](docs/screenshots/v2/tournament-bracket.png)|[![Database overview](docs/screenshots/v2/data-management.png)](docs/screenshots/v2/data-management.png)|[![Player profile](docs/screenshots/v2/player-profile.png)](docs/screenshots/v2/player-profile.png)|
|[![Schedule](docs/screenshots/v2/match-schedule.png)](docs/screenshots/v2/match-schedule.png)|[![Outbox](docs/screenshots/v2/sync-jobs.png)](docs/screenshots/v2/sync-jobs.png)|[![Standings](docs/screenshots/v2/team-standings.png)](docs/screenshots/v2/team-standings.png)|
|[![Mobile](docs/screenshots/v2/mobile-view.png)](docs/screenshots/v2/mobile-view.png)|[![Integrity](docs/screenshots/v2/data-integrity.png)](docs/screenshots/v2/data-integrity.png)|[![Match detail](docs/screenshots/v2/match-detail.png)](docs/screenshots/v2/match-detail.png)|

## Getting started

### Environment configuration

Use Node 24 and Docker Compose with Linux x86-64 containers. Review the SQL Server Developer license. Back up an existing V2 database and its credentials before upgrading. In PowerShell or Bash at the repository root, run `node infra/setup.cjs` only on a fresh checkout without .env.v2. The script generates private credentials and refuses to overwrite an existing file.

```sh
docker compose --env-file .env.v2 config -q
docker compose --env-file .env.v2 up -d --build
docker compose --env-file .env.v2 ps -a
```

The [environment template](.env.example) lists the five required Compose secrets. Keep the generated file local. The [backend template](backend/env.example) covers the alternative local-database setup.

### Admin account setup

Open [the portal](http://localhost:5173) and [readiness](http://localhost:5173/api/v1/health). [Register](http://localhost:5173/register) a FAN and replace myuser below with that username. A trusted local operator can assign the initial administrator role.

```sh
docker compose --env-file .env.v2 run --rm --no-deps migrate node promote.js myuser ADMIN
```

Sign in again. Follow the [user guide](docs/USER_GUIDE.md). See [deployment](docs/DEPLOYMENT.md) for local database variables. Use `docker compose --env-file .env.v2 stop` to preserve volumes. Never initialize V2 from legacy database reset or synthetic generation scripts.

### Create a demo tournament

The default database has **no sample tournaments**. Use fictional data for a portfolio walkthrough.

1. Create an upcoming BO3 season with a future start date in the Admin Console.
2. Create four teams and register them in the season. Create 20 players and assign five to each roster.
3. Activate the season. Preview and confirm a single round robin within its dates. Four teams produce six fixtures.
4. Select a fixture in Match Center. Enter a valid result and player lines, then confirm. Check the completed event in Synchronization Jobs and inspect standings.
5. Run Data Integrity for that season. Rebuild the cache if needed and repeat the check. See the [demo script](docs/DEMO_SCRIPT.md) for a delivery recovery exercise.

## Testing results

The release check passed ESLint, the production build, Compose configuration validation and 11 unit tests. The database group was skipped in the lightweight run. The prior isolated run passed all 12 groups including SQL Server, MongoDB, outbox replay, Edge navigation and filtered CSV and Excel exports. Docker Engine was unavailable for a fresh readiness probe during release preparation.

## Performance results

The Vite entry file decreased from 962.20 to 198.51 kB. Excel loads separately at 424.78 kB. These are bundle sizes. The [performance report](docs/PERFORMANCE_REPORT.md) also records local database timings and dataset limits.


Run npm ci and npm test inside backend for unit checks. Inside frontend run npm ci, npm run lint and npm run build. See the [test report](docs/TEST_REPORT.md) for isolated database and browser flags. [Build measurements](docs/PERFORMANCE_REPORT.md) distinguish the entry file from deferred chunks.

## Known limitations

This is an educational project for local use. Dedicated coach access, fan favorites, automatic cache refresh and full recovery drills remain open. See [progress](docs/PROGRESS.md) and [security](docs/SECURITY.md). Legacy Mongo utilities require LEGACY_MONGODB_URI and are outside the V2 workflow. Rotate any historically committed credentials before publication.

## Roadmap

Deferred work includes team-scoped coach access, fan favorites, personal profiles, automatic cache refresh, substitutions, duration-aware conflict checks, PDF export, recovery drills and verification of hosted CI. See the [development plan](docs/DEVELOPMENT_PLAN.md).

## Contributors

**Original coursework.** The project history credits Phan Thúy Vi and huynhthu214. Original source attributions and Git history are retained.

**V2 improvements.** The changes add recovery, competition planning, a role-aware interface and verification tooling. [Changelog](docs/CHANGELOG.md)
