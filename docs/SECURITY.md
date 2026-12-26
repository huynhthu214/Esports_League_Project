# v2.0.0 release review

The parent commit ff9de4a was verified against GitHub main. The four legacy MongoDB utilities below contained embedded credentials in that commit. Their V2 versions use LEGACY_MONGODB_URI. Removing the literals from the new tree does not remove them from main or historical commits. No credentials were used, rotated or rewritten during this release review. Treat historical credentials as exposed and rotate them separately if still active. The release excludes local environment files, logs, backups, browser state and test outputs. Portfolio images use synthetic data.

# Access and limitations
```mermaid
flowchart LR
 ADMIN --> Operations
 ADMIN --> Analytics
 ANALYST --> Analytics
 FAN --> Public
 COACH --> Public
```
No coach-private access is enabled yet. Route guards are complemented by backend role checks against SQL on protected requests. JWT uses HS256 and a one-hour maximum. Browser storage is tab-scoped and remains accessible to injected scripts. There is no central token revocation service. Passwords use bcrypt. Registration requires 3–50 username characters and 10 or more password characters within 72 UTF-8 bytes. Auth requests share an in-memory 15 per minute IP quota. Behind Nginx the proxy address is shared.

Keep .env.v2 private. Local Compose publishes only its HTTP frontend on loopback. SQL app login has scoped writes and broad schema read. Worker and API share application credentials. More privilege separation, TLS, per-client proxy limits, complete audit coverage and a legacy endpoint privacy review remain necessary. Do not expose this lab to the Internet.

## Release review
The legacy data.py, generate_data.py, run_indexes.js and run_aggregations.js utilities now use LEGACY_MONGODB_URI. Do not supply V2 credentials to these utilities. Historical commits can retain credential material. Rotate any affected accounts at their provider before publication. No history rewrite was performed. Compose grants the backend role-column update and player-cache writes. Critical result, role, schedule-plan and rebuild audits are transactional. Legacy mutations record HTTP outcome after the response on a best-effort basis.
