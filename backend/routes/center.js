const router = require("express").Router();
const { getPool, getMongoDb } = require("../config/db");
const { check, transaction, id } = require("../services/results");

async function audit(tx, req, action, resource) {
  await tx
    .request()
    .input("actor", req.user.userId)
    .input("action", action)
    .input("target", String(resource))
    .input("rid", req.requestId)
    .query(
      "INSERT AuditLog(Actor,Action,Resource,RequestId) VALUES(@actor,@action,@target,@rid)",
    );
}
router.get("/overview", async (req, res) => {
  const start = performance.now();
  const [[sql], jobs] = (
    await getPool().request().query(`
 SELECT (SELECT COUNT(*) FROM sys.tables WHERE schema_id=SCHEMA_ID('dbo')) Tables,
 (SELECT COUNT(*) FROM Matches) Matches,(SELECT COUNT(*) FROM Teams) Teams,
 (SELECT COUNT(*) FROM Players) Players,(SELECT COUNT(*) FROM Seasons) Seasons,
 (SELECT MAX(Finished) FROM Outbox) LastSync;
 SELECT State,COUNT(*) n FROM Outbox GROUP BY State`)
  ).recordsets;
  const sqlMs = Math.round(performance.now() - start);
  let mongo = null;
  try {
    const db = getMongoDb(),
      t = performance.now();
    const count = await db.collection("match_stats").countDocuments();
    const collections = await db
      .listCollections({ name: "match_stats" }, { nameOnly: true })
      .toArray();
    mongo = {
      documents: count,
      collections: collections.length,
      ms: Math.round(performance.now() - t),
    };
  } catch {
    /* SQL remains usable */
  }
  res.json({
    ...sql,
    sqlMs,
    mongo,
    counts: Object.fromEntries(jobs.map((j) => [j.State, j.n])),
  });
});
router.get("/audit", async (req, res) =>
  res.json(
    (
      await getPool()
        .request()
        .query(
          "SELECT TOP(500) Id,CreatedAt,Actor,Action,Resource,RequestId FROM AuditLog ORDER BY Id DESC",
        )
    ).recordset,
  ),
);
router.get("/users", async (req, res) =>
  res.json(
    (
      await getPool()
        .request()
        .query(
          "SELECT TOP(500) UserID,Username,Role,CreatedAt FROM Users ORDER BY UserID DESC",
        )
    ).recordset,
  ),
);
router.post("/role", async (req, res) => {
  const { user, role } = req.body || {};
  check(
    Number.isInteger(user) &&
      user !== req.user.userId &&
      ["ADMIN", "ANALYST", "FAN", "COACH"].includes(role),
    "Invalid role or self-change",
  );
  await transaction(async (tx) => {
    const result = await tx
      .request()
      .input("u", user)
      .input("r", role)
      .query("UPDATE Users SET Role=@r WHERE UserID=@u AND Role<>@r");
    check(result.rowsAffected[0], "No change", 409);
    await audit(tx, req, "role." + role, user);
  });
  res.sendStatus(200);
});

function compare(matches, docs) {
  const issues = [],
    byId = new Map();
  for (const d of docs) {
    if (byId.has(d.match_id))
      issues.push({ match: d.match_id, type: "duplicate" });
    byId.set(d.match_id, d);
  }
  for (const m of matches) {
    const d = byId.get(m.MatchID);
    const flag = (type) => issues.push({ match: m.MatchID, type });
    if (!d) {
      if (m.Revision) flag("missing");
      continue;
    }
    if (!m.Revision) flag("unexpected");
    if (d.season_id !== m.SeasonID) flag("season");
    if (d.revision !== m.Revision) flag("revision");
    if (d.winner_team_id !== m.WinnerTeamID) flag("winner");
    if (
      m.WinnerTeamID &&
      (d.teams?.length !== 2 ||
        d.teams[0]?.team_id !== m.Team1ID ||
        d.teams[1]?.team_id !== m.Team2ID)
    )
      flag("team");
    if (
      m.Payload &&
      JSON.stringify(d.teams) !== JSON.stringify(JSON.parse(m.Payload).teams)
    )
      flag("performance");
    byId.delete(m.MatchID);
  }
  for (const match of byId.keys()) issues.push({ match, type: "orphan" });
  return issues;
}
async function inspect(tx, s) {
  check(id(s), "Invalid season");
  const [matches, standings, cache] = (
    await tx.request().input("s", s).query(`
 SELECT TOP(1001) m.MatchID,m.SeasonID,m.WinnerTeamID,m.Team1ID,m.Team2ID,m.Revision,o.Payload
 FROM Matches m WITH(HOLDLOCK) LEFT JOIN Outbox o ON m.MatchID=o.MatchID AND m.Revision=o.Revision WHERE m.SeasonID=@s;
 SELECT e.TeamID FROM ExpectedStandings e LEFT JOIN TeamStandings t ON e.TeamID=t.TeamID AND e.SeasonID=t.SeasonID
 WHERE e.SeasonID=@s AND (t.TeamID IS NULL OR t.Wins<>e.Wins OR t.Losses<>e.Losses OR t.Points<>3*e.Wins OR t.GoalDiff<>e.GoalDiff OR t.WinRate<>ROUND(COALESCE(100.0*e.Wins/NULLIF(e.Wins+e.Losses,0),0),2));
 SELECT * FROM PlayerSeasonStats WHERE SeasonID=@s`)
  ).recordsets;
  const docs = await getMongoDb()
    .collection("match_stats")
    .find(
      {
        $or: [
          { season_id: s },
          { match_id: { $in: matches.map((m) => m.MatchID) } },
        ],
      },
      { projection: { games: 0 } },
    )
    .sort({ match_date: 1, match_id: 1 })
    .limit(1001)
    .toArray();
  check(Math.max(matches.length, docs.length) <= 1000, "Season too large", 422);
  const issues = compare(matches, docs);
  const totals = new Map();
  if (!issues.length)
    for (const d of docs)
      for (const team of d.teams)
        for (const p of team.players) {
          const r = totals.get(p.player_id) || {
            PlayerID: p.player_id,
            TotalMatches: 0,
            TotalKills: 0,
            TotalDeaths: 0,
            TotalAssists: 0,
            TotalGold: 0,
            AvgKDA: 0,
            AvgGPM: 0,
            WinRate: 0,
          };
          r.TeamID = team.team_id;
          r.TotalMatches++;
          r.TotalKills += p.kills;
          r.TotalDeaths += p.deaths;
          r.TotalAssists += p.assists;
          r.TotalGold += p.gold;
          r.AvgKDA += (p.kills + p.assists) / Math.max(1, p.deaths);
          r.AvgGPM += d.duration_minutes ? p.gold / d.duration_minutes : 0;
          r.WinRate += team.result === "WIN" ? 100 : 0;
          totals.set(p.player_id, r);
        }
  const rows = [...totals.values()];
  for (const r of rows)
    for (const key of ["AvgKDA", "AvgGPM", "WinRate"])
      r[key] = Number((r[key] / r.TotalMatches).toFixed(2));
  const stale = issues.length
    ? null
    : rows
        .filter(
          (r) =>
            !cache.some((c) =>
              Object.keys(r).every((k) => String(r[k]) === String(c[k])),
            ),
        )
        .map((r) => r.PlayerID)
        .concat(
          cache
            .filter((c) => c.TotalMatches && !totals.has(c.PlayerID))
            .map((c) => c.PlayerID),
        );
  return { issues, standings, stale, rows };
}
router.get("/integrity", async (req, res) => {
  const s = req.query.season;
  const { issues, standings, stale } = await inspect(getPool(), s);
  await audit(getPool(), req, "integrity.check", s);
  res.json({ issues, standings, stale });
});
router.post("/rebuild", async (req, res) => {
  const { season, confirm } = req.body || {};
  check(id(season) && confirm === season, "Confirm season");
  await transaction(async (tx) => {
    const lock = await tx
      .request()
      .input("s", season)
      .query(
        "SELECT SeasonID FROM Seasons WITH(UPDLOCK,HOLDLOCK) WHERE SeasonID=@s",
      );
    check(lock.recordset[0]?.SeasonID === season, "Unknown season");
    const { issues, rows } = await inspect(tx, season);
    check(!issues.length, "Resolve document issues first", 409);
    await tx.request().input("s", season).input("data", JSON.stringify(rows))
      .query(`
 EXEC RebuildStandings @s;
 UPDATE PlayerSeasonStats SET TotalMatches=0,TotalKills=0,TotalDeaths=0,TotalAssists=0,TotalGold=0,AvgKDA=0,AvgGPM=0,WinRate=0,LastSyncedAt=sysutcdatetime() WHERE SeasonID=@s;
 MERGE PlayerSeasonStats WITH(HOLDLOCK) t USING OPENJSON(@data) WITH(PlayerID varchar(10),TeamID varchar(10),TotalMatches int,TotalKills int,TotalDeaths int,TotalAssists int,TotalGold bigint,AvgKDA decimal(6,2),AvgGPM decimal(8,2),WinRate decimal(5,2)) v
 ON t.PlayerID=v.PlayerID AND t.SeasonID=@s
 WHEN MATCHED THEN UPDATE SET TeamID=v.TeamID,TotalMatches=v.TotalMatches,TotalKills=v.TotalKills,TotalDeaths=v.TotalDeaths,TotalAssists=v.TotalAssists,TotalGold=v.TotalGold,AvgKDA=v.AvgKDA,AvgGPM=v.AvgGPM,WinRate=v.WinRate
 WHEN NOT MATCHED THEN INSERT(PlayerID,SeasonID,TeamID,TotalMatches,TotalKills,TotalDeaths,TotalAssists,TotalGold,AvgKDA,AvgGPM,WinRate)
 VALUES(v.PlayerID,@s,v.TeamID,v.TotalMatches,v.TotalKills,v.TotalDeaths,v.TotalAssists,v.TotalGold,v.AvgKDA,v.AvgGPM,v.WinRate);`);
    await audit(tx, req, "integrity.rebuild", season);
  });
  res.sendStatus(200);
});
module.exports = { router, compare, audit };
