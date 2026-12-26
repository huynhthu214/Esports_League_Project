# V2 schema

The executable definitions are in backend/migrations. 001 creates tables and indexes, 002 installs the original procedures without demos, 003 creates views, 004 adds recomputation, 005 restricts roster registration and 006 guards transfers. SchemaHistory serializes installations via a transaction-owned application lock.

```mermaid
erDiagram
 Seasons ||--o{ SeasonTeams : admits
 Teams ||--o{ SeasonTeams : enters
 SeasonTeams ||--o{ Rosters : fields
 Players ||--o{ Rosters : joins
 Players ||--o{ TransferHistory : moves
 Seasons ||--o{ Matches : schedules
 Matches ||--o{ Outbox : revises
 Users ||--o{ Outbox : submits
 Seasons ||--o{ TeamStandings : ranks
 Players ||--o{ PlayerSeasonStats : aggregates
```
Relationships include application checks. The diagram does not imply every link has a composite foreign key.

```mermaid
flowchart TD
 doc["match_stats • unique match_id"] --> revision
 doc --> season_id
 doc --> teams["teams array"]
 teams --> players["players array"]
 players --> stats["kills, deaths, assists, gold, hero, position"]
```
The worker ensures the unique match index and season/date index on delivery. Collection-level validation remains open.

## 007
Seasons gains RegistrationEnd and ArchivedAt. Matches gains Stage (default league), RoundNo and Slot. A filtered unique index protects each playoff slot per season and round. Outbox gains LastAttempt and ErrorSummary. Existing documents and SQL keys are preserved.
