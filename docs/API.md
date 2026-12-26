# HTTP API
Prefix /api/v1 or /api. Send JSON and Authorization Bearer JWT on protected endpoints.

|Method and path|Access and contract|
|---|---|
|GET /live, /health|Public process liveness and SQL/Mongo probes. SQL failure returns 503|
|POST /auth/register, /auth/login|username and password. Register creates FAN only|
|GET /admin/seasons, /admin/teams|Public catalog|
|GET /admin/matches/schedule, /admin/matches/history, /admin/leaderboards/teams|Public, seasonId query|
|GET /admin/matches/:id/detail|Public SQL result with matching revision player lines|
|GET /analytics/*|ADMIN or ANALYST, including predict|
|POST /admin/seasons|ADMIN seasonId, seasonName, startDate, endDate, maxTeams, format|
|POST /ops/teams|ADMIN teamId and name|
|POST /admin/season-teams|ADMIN seasonId and teamIds array|
|POST /admin/players|ADMIN playerId, nickname, position|
|POST /admin/rosters|ADMIN seasonId, teamId and playerIds|
|POST /admin/transfers|ADMIN playerId, fromTeamId, toTeamId, seasonId|
|POST /ops/activate|ADMIN season|
|POST /ops/schedule|ADMIN match_id, season_id, team1, team2, date in ISO UTC ending Z, format|
|GET /ops/fixtures, /ops/check|ADMIN season query. Maximum 1100 fixtures for form|
|POST /admin/matches|ADMIN Idempotency-Key header of 8–100 word characters or hyphens|
|GET /ops/jobs, POST /ops/jobs/:id/retry|ADMIN sanitized latest events and failed-only retry|

For a result send match_id, revision, season_id, format, winner_team_id and teams in fixture order. Each has team_id, result WIN or LOSS, score and five players with player_id, hero, position, kills, deaths, assists and gold. To revoke send match_id, revision, cancel true and reason. Reuse the same key and identical body on transport retry. A changed revision needs a new key. See backend/test/core.test.js for executable requests. Expect 401 for missing credentials, 403 for insufficient permissions, 409 for stale submissions and 202 while pending.

## Portfolio additions
GET /league/:season is the public season projection. POST /league/:season/plan accepts teams, mode (single, double or playoff), UTC start, gap and capacity. A preview returns rows and hash. Resubmit the same input with confirm equal to the hash after review. POST /league/:season/manage accepts action edit, finish or archive. Editing uses name, deadline, start, end, maxTeams and format.

ADMIN GET routes under /ops include overview, users, audit, history/:match and integrity?season=ID. POST /ops/role accepts numeric user and role. Self changes are rejected. POST /ops/rebuild requires season and confirm both equal to the season identifier. POST /admin/matches optionally accepts mvp, duration_minutes and games. A game contains winner and players with player_id, kills, deaths, assists and gold.

The new integrity report supersedes the lighter compatibility check. Its issues and standings arrays describe discrepancies. stale is null when document problems prevent verification.
