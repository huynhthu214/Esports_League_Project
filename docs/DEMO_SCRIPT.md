# Classroom demonstration
Follow USER_GUIDE.md in a dedicated local demonstration. Stop the worker with `docker compose --env-file .env.v2 stop sync-worker`. Submit a valid BO3 series. Inspect SQL standings, the pending event and the missing projection reported by the season check.

Restart delivery with `docker compose --env-file .env.v2 start sync-worker`. Refresh jobs, repeat the check and inspect match detail. Replace the winner and show that only one win is counted. Revoke the result and show the fixture returns to the schedule. The worker pause demonstrates backlog accumulation. Injected delivery exceptions are covered separately by the integration suite.
