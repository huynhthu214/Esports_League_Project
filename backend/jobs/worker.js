require("dotenv").config({ quiet: true });
const db = require("../config/db");
async function deliver(event) {
  const mongo = db.getMongoDb();
  if (
    !/^EsportsV2(_[A-Za-z0-9]+)?$/.test(mongo.databaseName) ||
    mongo.databaseName !== db.sqlConfig.database
  )
    throw Error("Expected matching V2 databases");
  const col = mongo.collection("match_stats");
  await col.createIndex({ match_id: 1 }, { unique: true });
  await col.createIndex({ season_id: 1, match_date: -1 });
  const doc = JSON.parse(event.Payload);
  doc.match_date = new Date(doc.match_date);
  // Preserve the newer document even if a lease expires during delivery.
  await col.updateOne(
    { match_id: doc.match_id },
    [
      {
        $replaceWith: {
          $cond: [
            { $lt: [{ $ifNull: ["$revision", 0] }, doc.revision] },
            { $literal: doc },
            "$$ROOT",
          ],
        },
      },
    ],
    { upsert: true, writeConcern: { w: "majority" } },
  );
}
async function tick(send = deliver) {
  const pool = db.getPool();
  const event = (
    await pool.request().query(`
    ;WITH candidate AS (
      SELECT TOP(1) * FROM Outbox WITH(UPDLOCK,READPAST,ROWLOCK)
      WHERE State IN ('pending','processing') AND Due<=sysutcdatetime()
      ORDER BY Due,CreatedAt
    )
    UPDATE candidate SET State=CASE WHEN Attempts>=5 THEN 'failed' ELSE 'processing' END,
      LastAttempt=sysutcdatetime(),Attempts=Attempts+1,Lease=newid(),
      Due=dateadd(second,60,sysutcdatetime()) OUTPUT inserted.*`)
  ).recordset[0];
  if (!event) return false;
  if (event.State === "failed") return true;
  let ok = false;
  try {
    await send(event);
    ok = true;
  } catch {
    console.warn("Delivery failed", event.EventId);
  }
  await pool
    .request()
    .input("event", event.EventId)
    .input("lease", event.Lease)
    .input("ok", db.sql.Bit, ok).query(`
    UPDATE Outbox SET ErrorSummary=IIF(@ok=1,NULL,'Analytics delivery failed'),State=CASE WHEN @ok=1 THEN 'completed' WHEN Attempts>=5 THEN 'failed' ELSE 'pending' END,
      Finished=CASE WHEN @ok=1 THEN sysutcdatetime() END,
      Due=dateadd(second,power(2,Attempts),sysutcdatetime()),Lease=NULL
    WHERE EventId=@event AND Lease=@lease`);
  return true;
}
if (require.main === module) {
  async function loop() {
    let delay = 1500;
    try {
      if (!loop.ready) {
        await db.connectSQL();
        await db.connectMongo();
        loop.ready = true;
      }
      if (await tick()) delay = 10;
    } catch {
      console.warn("Worker unavailable");
    }
    setTimeout(loop, delay);
  }
  loop();
}
module.exports = { tick, deliver };
