# League Hub guide
Register a FAN at /register. A trusted operator can promote the initial administrator following the README. Sign in again after role changes. ADMIN sees operations and analytics. ANALYST sees the analyst workspace. COACH currently has only public access.

## Tournament workflow
1. Open /admin/season. Pick a new season ID of up to ten letters, digits, underscores or hyphens, a future start and an end within 180 days. Use /admin/tournaments to edit an upcoming season, including its registration deadline. An empty cutoff keeps registration available until completion.
2. Create clubs at /admin/teams. Select them at /admin/season-teams. Add individual players in /admin/players. At /admin/roster register five to ten distinct players per team.
3. Activate the season from /admin/tournaments once every registered team has a roster. Open /admin/schedule. Select participants and single or double round robin. Pick local start time, daily capacity and the gap from the last day of one round to the next. Inspect the UTC preview, then save and confirm. Existing pairs block regeneration.
4. For single elimination choose 2, 4, 8, 16 or 32 teams. First-round pairs follow displayed order. Once every result in the round is confirmed, preview a later playoff date. Winners are selected in slot order. Publishing freezes earlier results. Open /tournaments and click a fixture in the bracket to inspect details.
5. Open /admin/match. Pick the season and match. Enter series wins and five players per side. Choose total statistics or a game count. In game mode select each winner and enter each player's kills, deaths, assists and gold per game. Optional duration is in minutes. MVP must be a participant. Confirm the score preview. Corrections replace all supplied statistics. Revocation returns a match to the schedule.
6. Review /standings and /matches. Finish a season only when all fixtures, including the playoff final if applicable, have results. Archive the completed season from the management page.

## Data Management Center
Open /admin/data-management. The overview shows SQL and Mongo counts, measured query times, outbox state totals and last completion. Use Synchronization Jobs to retry a failed job. Switch to Data Integrity, choose the exact season and run the check. Inspect or export the findings. Restore connectivity and retry failed jobs before rebuilding. Missing or inconsistent documents block cache rebuilds. A rebuild refreshes standings and player totals for the confirmed season. Run the check again. Orphans require investigation and are never automatically removed.

## Reports
Use search before CSV or Excel export. The export includes all filtered rows across pages, with underlying IDs for linked labels. Dashboard date boundaries use UTC. Player filters select matches with matching delivered lines. A pending or offline indicator means analytical coverage is incomplete. Use /analyst/compare or /analyst/teams for head-to-head comparisons. Prediction combines season win rate, normalized points and recent form. It is not a trained model.
