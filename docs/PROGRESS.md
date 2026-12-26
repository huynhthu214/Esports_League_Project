# v2.0.0 baseline

Release branch feature/esports-v2. The previous readiness check below belongs to the integration checkpoint. The release-only check could not contact the Docker engine or the local HTTP endpoint. No services were started or stopped.

# V2 local release candidate

Branch feature/esports-v2. The original local checkpoint remains in the same working tree. No remote push. Readiness and the season catalog were queried through Nginx. The local Compose instance has no seeded tournaments. Edge screenshots use an independent synthetic tournament.

## Completed in this iteration

- Migration 007 adds registration cutoff, archival timestamp, playoff stage, round and slot, plus attempt metadata. The previous six versions remain unchanged. A COPY_ONLY SQL backup with checksum was verified inside the local SQL volume before applying 007. This is not an off-host disaster recovery backup.
- backend/routes/competition.js implements lifecycle checks, preview hashes, scheduling and season read models. backend/routes/center.js implements integrity checks, administrative roles, metrics and transactional cache rebuild. operations.js exposes match revision history. The original result transaction and worker retain revision fencing.
- frontend/src/components/Sidebar.jsx and Hub.jsx, hub.css, App.jsx and pages Portal, Planner and Center provide the shared layouts, role navigation, tables, dialogs, reports and dashboard routes. Existing specialist forms and analyst charts remain in use. Several legacy source pages are retained outside the active route tree.
- backend/test, frontend/e2e.mjs and frontend/portfolio.mjs exercise isolated fixtures. The latest run passed all 12 Node test groups. See TEST_REPORT.md for scope.

## Remaining limitations

The league dashboard covers 1,100 fixtures per season. Reconciliation caps each store at 1,000 records. Jobs show the latest 100 events, match history the latest 200 revisions, users and audit the latest 500 rows. The report tables search and paginate loaded rows. Match Center assumes the same five players for each game, with series-level hero selection. Scheduling checks equal start times and existing pairs, without duration-based collision windows. Playoff advancement requires an administrator to publish the next round. All confirmed fixtures count in standings.

The older analyst endpoints retain independent aggregation logic. The season dashboard filters out mismatched document revisions. The player cache is manually rebuilt. Creating a new season requires a future date in the existing form. Some older screens retain local styles. No team-scoped coach access, fan favorites, live feed, PDF, global single sign-out or automated recovery from externally deleted documents. Operator credential rotation and a full security review remain necessary before public exposure.
