# Selected data dictionary
|Field|Meaning|
|---|---|
|MatchID|Scheduled series identifier, up to 20 ASCII letters, digits, hyphens or underscores|
|Revision|Zero before first result. Increments for corrections and revocations|
|WinnerTeamID|Null for a fixture without a confirmed result|
|GoalDiff|Games won less games lost|
|RequestKey|Unique, case-sensitive submission key|
|Digest|SHA-256 of serialized request for replay comparison|
|Lease / Due|Delivery ownership token and UTC claim deadline|
|match_stats.revision|Latest delivered SQL revision|
|PlayerSeasonStats.TeamID|Last participating team by match date and match ID|
|AvgKDA|Mean of per-series (kills + assists) / max(1, deaths)|
|AvgGPM|Legacy zero fallback where duration is absent. No measured GPM without durations|
