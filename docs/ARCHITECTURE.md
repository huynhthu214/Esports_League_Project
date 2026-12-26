# Architecture
```mermaid
flowchart LR
 Browser --> Nginx --> Express
 Express --> SQL[(SQL Server)]
 Express --> Mongo[(MongoDB)]
 SQL --> Worker --> Mongo
 Mongo --> Python --> SQL
```

SQL owns the schedule, series outcome, eligibility, identity and event history. MongoDB owns analytical queries over the latest player lines. A durable copy of the submitted lines remains inside the SQL outbox. PlayerSeasonStats is a rebuildable SQL projection. SQL ACID covers one transaction. Mongo updates are atomic per match. The two commits permit temporary divergence and replay.

The local Compose topology has one instance of each database. It has no replica failover. During a partition the API requires SQL for writes and can serve SQL while analytics is unavailable. Replica write concerns, quorum and read preferences determine availability and consistency under alternative deployments. Neither product has a universal CAP label.
