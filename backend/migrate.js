require("dotenv").config({ quiet: true });
const fs = require("node:fs");
const { sql, sqlConfig } = require("./config/db");

async function migrate() {
  const name = sqlConfig.database;
  if (!/^EsportsV2(_[A-Za-z0-9]+)?$/.test(name))
    throw Error("Use a dedicated EsportsV2 database");
  const master = await new sql.ConnectionPool({
    ...sqlConfig,
    database: "master",
  }).connect();
  try {
    await master
      .request()
      .batch(`IF DB_ID('${name}') IS NULL CREATE DATABASE [${name}]`);
  } finally {
    await master.close();
  }
  const pool = await new sql.ConnectionPool(sqlConfig).connect();
  const tx = pool.transaction();
  try {
    await tx.begin();
    await tx.request().batch(`
      DECLARE @lock int;
      EXEC @lock=sp_getapplock @Resource='hub-migrate',@LockMode='Exclusive',@LockTimeout=5000;
      IF @lock<0 THROW 51000,'Migration busy',1;
      IF OBJECT_ID('SchemaHistory') IS NULL BEGIN
        IF EXISTS (SELECT 1 FROM sys.tables WHERE is_ms_shipped=0) THROW 51001,'Expected empty database',1;
        CREATE TABLE SchemaHistory(Version varchar(100) PRIMARY KEY, Applied datetime2 DEFAULT sysutcdatetime());
      END`);
    const dir = __dirname + "/migrations";
    for (const file of fs.readdirSync(dir).sort()) {
      if (
        (
          await tx
            .request()
            .input("v", file)
            .query("SELECT Version FROM SchemaHistory WHERE Version=@v")
        ).recordset.length
      )
        continue;
      for (const batch of fs
        .readFileSync(dir + "/" + file, "utf8")
        .split(/^GO\s*$/im)) {
        if (batch.trim()) await tx.request().batch(batch);
      }
      await tx
        .request()
        .input("v", file)
        .query("INSERT SchemaHistory(Version) VALUES(@v)");
      console.log("Applied", file);
    }
    await tx.commit();
  } catch (e) {
    await tx.rollback().catch(() => {});
    throw e;
  } finally {
    await pool.close();
  }
}
async function start() {
  for (let attempt = 1; ; attempt++) {
    try {
      return await migrate();
    } catch (err) {
      if (attempt >= 8 || !["ELOGIN", "ESOCKET", "ETIMEOUT"].includes(err.code))
        throw err;
      console.warn("Waiting for SQL database", attempt);
      await new Promise(resolve => setTimeout(resolve, 3000));
    }
  }
}
start().catch((e) => {
  console.error(
    e.code,
    e.number,
    e.lineNumber,
    e.code === "EREQUEST" ? e.message : "Migration connection failed",
  );
  process.exitCode = 1;
});
