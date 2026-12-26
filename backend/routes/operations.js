const router = require("express").Router();
const { getPool, getMongoDb } = require("../config/db");
const { verifyToken, requireAdmin } = require("../middleware/authMiddleware");
const { check, id } = require("../services/results");
router.use(verifyToken, requireAdmin);
router.use(require("./center").router);
router.get("/history/:match", async (req, res) => {
  check(/^[\w-]{1,20}$/.test(req.params.match), "Invalid match");
  const rows = await getPool().request().input("id", req.params.match)
    .query(`SELECT TOP(200) Revision,State,CreatedAt,Actor,EventId,
 COALESCE(JSON_VALUE(Payload,'$.teams[0].score')+' - '+JSON_VALUE(Payload,'$.teams[1].score'),'Revoked') Score FROM Outbox WHERE MatchID=@id ORDER BY Revision DESC`);
  res.json(rows.recordset);
});
router.get("/jobs", async (req, res) => {
  const jobs = await getPool().request().query(`
    SELECT TOP(100) EventId,MatchID,Revision,State,Attempts,CreatedAt,Finished,LastAttempt,ErrorSummary,
    COALESCE(JSON_VALUE(Payload,'$.teams[0].score')+' - '+JSON_VALUE(Payload,'$.teams[1].score'),'Revoked') Score
    FROM Outbox ORDER BY CreatedAt DESC`);
  res.json(jobs.recordset);
});
router.post("/jobs/:id/retry", async (req, res) => {
  check(
    /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(req.params.id),
    "Invalid event",
  );
  const result = await getPool()
    .request()
    .input("id", req.params.id)
    .input("actor", req.user.userId)
    .input("request", req.requestId).query(`
      SET XACT_ABORT ON; BEGIN TRAN; UPDATE Outbox SET Attempts=0,State='pending',Due=sysutcdatetime()
      WHERE EventId=@id AND State='failed'; IF @@ROWCOUNT=1 INSERT AuditLog(Actor,Action,Resource,RequestId) VALUES(@actor,'sync.retry',@id,@request); COMMIT`);
  check(result.rowsAffected[0] === 1, "Expected failed event", 409);
  res.sendStatus(202);
});
router.get("/check", async (req, res) => {
  const s = req.query.season;
  check(id(s), "Season required");
  const [matches, standings] = (
    await getPool().request().input("s", s).query(`
    SELECT TOP(1001) MatchID,Revision,SeasonID,WinnerTeamID FROM Matches WHERE SeasonID=@s AND Revision>0;
    SELECT e.TeamID FROM ExpectedStandings e LEFT JOIN TeamStandings t ON t.SeasonID=e.SeasonID AND t.TeamID=e.TeamID
    WHERE e.SeasonID=@s AND (t.TeamID IS NULL OR e.Wins<>t.Wins OR e.Losses<>t.Losses OR e.GoalDiff<>t.GoalDiff OR t.Points<>3*e.Wins)`)
  ).recordsets;
  const docs = await getMongoDb()
    .collection("match_stats")
    .find(
      { season_id: s },
      { projection: { match_id: 1, revision: 1, winner_team_id: 1 } },
    )
    .limit(1001)
    .toArray();
  check(
    Math.max(matches.length, docs.length) <= 1000,
    "Season exceeds check limit",
    422,
  );
  const byId = new Map(docs.map((d) => [d.match_id, d]));
  const issues = [];
  for (const m of matches) {
    const d = byId.get(m.MatchID);
    if (!d || d.revision !== m.Revision || d.winner_team_id !== m.WinnerTeamID)
      issues.push({ match: m.MatchID, type: d ? "mismatch" : "missing" });
    byId.delete(m.MatchID);
  }
  for (const match of byId.keys()) issues.push({ match, type: "orphan" });
  res.json({ issues, standings });
});
router.post("/schedule", async (req, res) => {
  const { match_id, season_id, team1, team2, date, format } = req.body || {};
  check(
    [season_id, team1, team2].every(id) &&
      team1.toUpperCase() !== team2.toUpperCase() &&
      typeof match_id === "string" &&
      /^[\w-]{1,20}$/.test(match_id) &&
      ["BO1", "BO3", "BO5"].includes(format) &&
      typeof date === "string" &&
      date.endsWith("Z") &&
      Number.isFinite(Date.parse(date)),
    "Invalid fixture",
  );
  const result = await getPool()
    .request()
    .input("id", match_id)
    .input("s", season_id)
    .input("a", team1)
    .input("b", team2)
    .input("d", new Date(date))
    .input("f", format).query(`
    INSERT Matches(MatchID,SeasonID,Team1ID,Team2ID,MatchDate,Format)
    SELECT @id,@s,@a,@b,@d,@f FROM Seasons WITH(UPDLOCK,HOLDLOCK)
    WHERE SeasonID=@s AND Status IN ('ACTIVE','UPCOMING') AND CAST(@d AS date) BETWEEN StartDate AND EndDate
      AND 2=(SELECT COUNT(*) FROM SeasonTeams WITH(HOLDLOCK) WHERE SeasonID=@s AND TeamID IN(@a,@b) AND Status='ACTIVE')
      AND NOT EXISTS(SELECT 1 FROM Matches WITH(UPDLOCK,HOLDLOCK) WHERE MatchID=@id OR
        (MatchDate=@d AND (Team1ID IN(@a,@b) OR Team2ID IN(@a,@b))))`);
  check(result.rowsAffected[0] === 1, "Ineligible or conflicting fixture", 409);
  res.sendStatus(201);
});
router.get("/fixtures", async (req, res) => {
  const season = req.query.season;
  check(id(season), "Season required");
  const [matches, teams, players] = (
    await getPool().request().input("s", season).query(`
    SELECT TOP(1101) MatchID,Team1ID,Team2ID,Team1Score,Team2Score,WinnerTeamID,Revision,MatchDate,Format
    FROM Matches WHERE SeasonID=@s ORDER BY MatchDate DESC;
    SELECT t.TeamID,t.TeamName FROM SeasonTeams st JOIN Teams t ON st.TeamID=t.TeamID
    WHERE st.SeasonID=@s AND st.Status='ACTIVE';
    SELECT r.PlayerID,r.TeamID,r.JoinDate,r.LeaveDate,r.Status,p.Nickname,p.Position
    FROM Rosters r JOIN Players p ON p.PlayerID=r.PlayerID WHERE r.SeasonID=@s;`)
  ).recordsets;
  check(matches.length <= 1100, "Too many matches", 422);
  for (const m of matches)
    m.players = players.filter(
      (p) =>
        [m.Team1ID, m.Team2ID].includes(p.TeamID) &&
        p.JoinDate <= m.MatchDate &&
        (p.LeaveDate ? p.LeaveDate > m.MatchDate : p.Status === "ACTIVE"),
    );
  res.json({ matches, teams });
});
router.post("/teams", async (req, res) => {
  const { teamId, name } = req.body || {};
  check(
    id(teamId) && typeof name === "string" && name.trim() && name.length <= 100,
    "Invalid team",
  );
  const r = await getPool()
    .request()
    .input("id", teamId)
    .input("name", name.trim()).query(`
    INSERT Teams(TeamID,ShortName,TeamName) SELECT @id,@id,@name
    WHERE NOT EXISTS(SELECT 1 FROM Teams WITH(UPDLOCK,HOLDLOCK) WHERE TeamID=@id OR ShortName=@id OR TeamName=@name)`);
  check(r.rowsAffected[0] === 1, "Team already exists", 409);
  res.sendStatus(201);
});
router.post("/activate", async (req, res) => {
  check(id(req.body?.season), "Invalid season");
  const r = await getPool().request().input("s", req.body.season).query(`
    UPDATE Seasons SET Status='ACTIVE' WHERE SeasonID=@s AND Status='UPCOMING'
      AND 2<=(SELECT COUNT(*) FROM SeasonTeams WHERE SeasonID=@s AND Status='ACTIVE')
      AND NOT EXISTS(SELECT 1 FROM SeasonTeams st WHERE st.SeasonID=@s AND st.Status='ACTIVE'
        AND 5>(SELECT COUNT(*) FROM Rosters WHERE SeasonID=@s AND TeamID=st.TeamID AND Status='ACTIVE'))`);
  check(
    r.rowsAffected[0] === 1,
    "Need upcoming season, two teams and complete rosters",
    409,
  );
  res.sendStatus(200);
});
module.exports = router;
