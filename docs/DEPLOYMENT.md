# Windows PowerShell and Linux Bash
From the repository root use Node 24 and Docker Compose with Linux x86-64 containers. Allocate enough RAM for SQL Server (3 GiB container limit), MongoDB, builds and the host. Avoid concurrent SQL environments on memory-constrained machines.

On a new checkout only run `node infra/setup.cjs`. This creates .env.v2 exclusively. The file is already present in the development workspace. Do not overwrite it or commit it. Keep backups of credentials separately. Before upgrading a populated installation, take and verify SQL and MongoDB backups. No automatic backup or migration of legacy data is included.

The same commands work in PowerShell and Bash.
```sh
docker compose --env-file .env.v2 config -q
docker compose --env-file .env.v2 up -d --build
docker compose --env-file .env.v2 ps -a
docker compose --env-file .env.v2 logs --tail 20 migrate
```
Open http://localhost:5173/api/v1/health. An exited migration with code 0 is expected. SQL readiness can precede application database recovery. Connection retries are bounded. Check credentials and database state if migration keeps failing. To stop while preserving volumes run `docker compose --env-file .env.v2 stop`. Never remove volumes for a restart.

## Local databases
Use a fresh SQL database name EsportsV2 or EsportsV2_Test and an identically named Mongo database in the URI. Set variables from backend/env.example in the shell to override any existing .env without changing it. Supply a random JWT secret of at least 32 characters. Use operator credentials for migration and promotion. Run with application credentials after provisioning. SQL connection defaults are for local development. Use npm.cmd in PowerShell if script execution is restricted.

```sh
cd backend
npm ci
npm run migrate
npm start
```
In a second terminal with the same database configuration run `cd backend` and `npm run worker`. In a third terminal run `cd frontend`, `npm ci`, then `npm run dev`. Free port 5173 first. The API defaults to http://localhost:5000/api. Local setup requires separate grants equivalent to backend/provision.js. No hosted services are needed.
