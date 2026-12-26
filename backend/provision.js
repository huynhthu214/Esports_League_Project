const { sql, sqlConfig } = require("./config/db");
async function provision() {
  if (
    sqlConfig.database !== "EsportsV2" ||
    !/^[a-zA-Z0-9_-]{24,96}$/.test(process.env.APP_PASSWORD || "")
  )
    throw Error("Expected EsportsV2 and strong URL-safe APP_PASSWORD");
  const pool = await new sql.ConnectionPool(sqlConfig).connect();
  try {
    await pool.request().input("secret", process.env.APP_PASSWORD).query(`
      IF SUSER_ID('hub_app') IS NULL BEGIN
        DECLARE @ddl nvarchar(max)=N'CREATE LOGIN hub_app WITH PASSWORD='+QUOTENAME(@secret,CHAR(39)) ;
        EXEC(@ddl);
      END`);
    await pool.request().batch(`
      IF USER_ID('hub_app') IS NULL CREATE USER hub_app FOR LOGIN hub_app;
      GRANT SELECT ON SCHEMA::dbo TO hub_app;
      GRANT UPDATE ON Users(Role) TO hub_app;
      GRANT INSERT,UPDATE ON PlayerSeasonStats TO hub_app;
      GRANT INSERT ON Users TO hub_app;
      GRANT INSERT ON AuditLog TO hub_app;
      GRANT INSERT ON Teams TO hub_app;
      GRANT INSERT ON SeasonTeams TO hub_app;
      GRANT INSERT, UPDATE ON Seasons TO hub_app;
      GRANT INSERT, UPDATE ON Matches TO hub_app;
      GRANT INSERT, UPDATE ON Players TO hub_app;
      GRANT UPDATE ON Rosters TO hub_app;
      GRANT INSERT, UPDATE ON Outbox TO hub_app;
      GRANT EXECUTE ON RebuildStandings TO hub_app;
      GRANT EXECUTE ON sp_GetTeamRoster TO hub_app;
      GRANT EXECUTE ON sp_RegisterTeamToSeason TO hub_app;
      GRANT EXECUTE ON sp_TransferPlayer TO hub_app;`);
  } finally {
    await pool.close();
  }
}
provision().catch(() => {
  console.error("SQL provisioning failed");
  process.exitCode = 1;
});
