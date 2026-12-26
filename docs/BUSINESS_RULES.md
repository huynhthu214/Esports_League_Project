# Competition rules
UPCOMING → ACTIVE requires at least two registered teams and five active players per team. Registration permits UPCOMING or ACTIVE up to MaxTeams. A filtered unique index enforces one active roster per player and season. Membership includes JoinDate and excludes LeaveDate. A transfer locks the relevant rows and rejects conflicts with same-day or later recorded appearances. The inherited roster key prevents a second stint at the same team in one season.

A scheduled fixture requires two registered teams and a UTC timestamp inside the season. Exact same-time collisions are rejected. Each side submits five distinct eligible players. BO1, BO3 and BO5 require 1, 2 and 3 wins respectively. The losing score must be lower. Submission publishes immediately. Revocation returns a result to the schedule.

Standings count confirmed winners only. A win gives three points. The inherited standings view orders by wins, percentage then game differential with dense ranking. There are no configurable tie breaks yet.

## Lifecycle and playoffs
Only UPCOMING settings can be edited. Registration remains possible through the UTC cutoff inclusively. Completion requires at least one fixture, no unfinished matches and a final if playoffs started. Archival adds a timestamp without removing history. Round robin rotates a fixed seed with a bye for odd counts. Return legs reverse sides. Playoff pairing follows seed order, then prior winners in slot order. Earlier rounds are locked after a later round is scheduled.

A series can include game statistics. Each game covers the same ten distinct starters exactly once. Counts and winners must match the series, no games may follow the deciding win and each participant's totals are checked. Duration is optional, from 1 to 1440 minutes.
