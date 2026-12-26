# Delivery and recovery
```mermaid
flowchart LR
 SQLCommit --> pending --> processing
 processing -->|acknowledged| completed
 processing -->|backoff| pending
 processing -->|retry limit| failed
 failed -->|ADMIN retry| pending
```
One atomic SQL claim uses UPDLOCK and READPAST. Lease expiry after 60 seconds allows reclamation. The lease token fences late acknowledgements. Duplicate writes and old revisions leave the newest document unchanged. Failures wait 2, 4, 8 and 16 seconds before the fifth attempt. Revocation writes an empty tombstone.

```mermaid
flowchart TD
 Missing --> CheckJobs --> RestoreConnectivity --> RetryFailed --> Recheck
 Recheck -->|aligned| BatchRefresh
 Recheck -->|orphan| Investigate
```
Use /admin/match to inspect the latest 100 jobs and run read-only season checks. Never remove an orphan automatically. Checks compare revised matches to documents by ID, revision and winner and compare wins, losses, points and differential. They are limited to 1000 records on either side and can observe a concurrent update. Repeat after delivery settles. Completed jobs with external data loss need operator investigation.

For local databases, install pymongo, pyodbc, python-dotenv and Microsoft ODBC Driver 17. Export the same SQL_* and MONGODB_URI variables as the API with operator permissions to maintain PlayerSeasonStats. Run `python integration_scripts/sync_standings.py SEASON_ID`. The job checks season revisions, zeroes stale cache totals and merges the season in a SQL transaction. A mismatch aborts. Keep this manual job separate from the Compose app account. Read access to MongoDB and separate SQL cache write privileges are needed.
