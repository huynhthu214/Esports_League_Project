# Result processing
```mermaid
sequenceDiagram
 participant A as Admin
 participant E as Express
 participant S as SQL
 participant W as Worker
 participant M as Mongo
 A->>E: Result and idempotency key
 E->>S: Lock, validate revision and eligibility
 E->>S: Update match, rebuild standings, audit, enqueue
 S-->>E: Commit
 E-->>A: 202 with event ID
 W->>S: Claim due event
 W->>M: Conditional upsert
 W->>S: Finish with matching lease
```

```mermaid
flowchart LR
 Registration --> Roster --> Lock
 Lock --> Validate
 Validate -->|eligible| CloseOld --> OpenNew --> History --> Commit
 Validate -->|conflict| Rollback
```
