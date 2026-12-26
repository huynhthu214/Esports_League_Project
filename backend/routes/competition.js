const router = require("express").Router();
const { getPool, getMongoDb } = require("../config/db");
const { check, id, transaction } = require("../services/results");
const { audit } = require("./center");
const { verifyToken, requireAdmin } = require("../middleware/authMiddleware");
const { createHash } = require("node:crypto");
function rounds(teams, twice = false) {
  const list = [...teams],
    out = [];
  if (list.length % 2) list.push(null);
  for (let j = 0; j < list.length - 1; j++) {
    const pairs = [];
    for (let i = 0; i < list.length / 2; i++) {
      const a = list[i],
        b = list[list.length - 1 - i];
      if (a && b) pairs.push((i + j) % 2 ? [b, a] : [a, b]);
    }
    out.push(pairs);
    list.splice(1, 0, list.pop());
  }
  return twice ? out.concat(out.map((r) => r.map(([a, b]) => [b, a]))) : out;
}
function playoff(teams, previous) {
  if (!previous.length) {
    check(
      [2, 4, 8, 16, 32].includes(teams.length),
      "Select 2, 4, 8, 16 or 32 seeds",
    );
    return { round: 1, seeds: teams };
  }
  const last = Math.max(...previous.map((m) => m.RoundNo));
  const games = previous
    .filter((m) => m.RoundNo === last)
    .sort((a, b) => a.Slot - b.Slot);
  check(
    games.length > 1 && games.every((m) => m.WinnerTeamID),
    "Final reached or previous round unfinished",
    409,
  );
  return { round: last + 1, seeds: games.map((m) => m.WinnerTeamID) };
}
router.get("/:season", async (req, res) => {
  const s = req.params.season;
  check(id(s), "Invalid season");
  const [matches, teams, players] = (
    await getPool().request().input("s", s).query(`
 SELECT TOP(1101) MatchID,Team1ID,Team2ID,Team1Score,Team2Score,WinnerTeamID,MatchDate,Revision,Format,Stage,RoundNo,Slot,DurationMinutes,MVPPlayerID FROM Matches WHERE SeasonID=@s ORDER BY MatchDate,MatchID;
 SELECT t.TeamID,t.TeamName,t.Region,t.ShortName,ts.Wins,ts.Losses,ts.Points,ts.GoalDiff,ts.WinRate FROM Teams t JOIN SeasonTeams st ON st.TeamID=t.TeamID LEFT JOIN TeamStandings ts ON ts.TeamID=t.TeamID AND ts.SeasonID=st.SeasonID WHERE st.SeasonID=@s AND st.Status='ACTIVE' ORDER BY ts.Wins DESC,ts.WinRate DESC,ts.GoalDiff DESC,t.TeamName;
 SELECT p.PlayerID,p.Nickname,p.Position,r.TeamID,r.Status FROM Players p JOIN Rosters r ON p.PlayerID=r.PlayerID WHERE r.SeasonID=@s`)
  ).recordsets;
  check(matches.length <= 1100, "Season exceeds dashboard limit", 422);
  let analytics = "current";
  try {
    const docs = await getMongoDb()
      .collection("match_stats")
      .find(
        { season_id: s },
        {
          projection: { teams: 1, match_id: 1, revision: 1, winner_team_id: 1 },
        },
      )
      .limit(1101)
      .toArray();
    const index = new Map(docs.map((d) => [d.match_id, d]));
    for (const m of matches.filter((m) => m.WinnerTeamID)) {
      const d = index.get(m.MatchID);
      if (
        d?.revision === m.Revision &&
        d.winner_team_id === m.WinnerTeamID &&
        d.teams?.[0]?.team_id === m.Team1ID &&
        d.teams?.[1]?.team_id === m.Team2ID
      )
        m.lines = d.teams;
      else analytics = "pending";
    }
  } catch {
    analytics = "offline";
  }
  res.json({ matches, teams, players, analytics, updated: new Date() });
});
router.use(verifyToken, requireAdmin);
router.post("/:season/manage", async (req, res) => {
  const s = req.params.season,
    { action, name, deadline, maxTeams, format, start, end } = req.body || {};
  check(id(s), "Invalid season");
  await transaction(async (tx) => {
    const request = () => tx.request().input("s", s);
    let result;
    if (action === "edit") {
      check(
        typeof name === "string" &&
          name.trim() &&
          name.length <= 100 &&
          Number.isInteger(maxTeams) &&
          maxTeams >= 4 &&
          maxTeams <= 32 &&
          ["BO1", "BO3", "BO5"].includes(format),
        "Invalid season settings",
      );
      check(
        [start, end, ...(deadline ? [deadline] : [])].every(
          (x) =>
            typeof x === "string" &&
            /^\d{4}-\d\d-\d\d$/.test(x) &&
            Number.isFinite(Date.parse(x)),
        ) &&
          start < end &&
          (!deadline || deadline <= end),
        "Check dates",
      );
      result = await request()
        .input("name", name)
        .input("d", deadline || null)
        .input("a", start)
        .input("b", end)
        .input("n", maxTeams)
        .input("f", format).query(`
 UPDATE Seasons SET SeasonName=@name,RegistrationEnd=@d,MaxTeams=@n,Format=@f,StartDate=@a,EndDate=@b WHERE SeasonID=@s AND Status='UPCOMING'
 AND @n>=(SELECT COUNT(*) FROM SeasonTeams WHERE SeasonID=@s) AND NOT EXISTS(SELECT 1 FROM Matches WHERE SeasonID=@s AND CAST(MatchDate AS date) NOT BETWEEN @a AND @b)`);
    } else if (action === "finish") {
      result = await request()
        .query(`UPDATE Seasons SET Status='COMPLETED' WHERE SeasonID=@s AND Status='ACTIVE'
 AND EXISTS(SELECT 1 FROM Matches WHERE SeasonID=@s) AND NOT EXISTS(SELECT 1 FROM Matches WHERE SeasonID=@s AND WinnerTeamID IS NULL)
 AND (SELECT COUNT(*) FROM Matches WHERE SeasonID=@s AND Stage='playoff' AND RoundNo=(SELECT MAX(RoundNo) FROM Matches WHERE SeasonID=@s AND Stage='playoff'))<=1`);
    } else {
      check(action === "archive", "Unsupported action");
      result = await request().query(
        "UPDATE Seasons SET ArchivedAt=sysutcdatetime() WHERE SeasonID=@s AND Status='COMPLETED' AND ArchivedAt IS NULL",
      );
    }
    check(
      result.rowsAffected[0],
      "Invalid transition or pending fixtures",
      409,
    );
    await audit(tx, req, "season." + action, s);
  });
  res.sendStatus(200);
});
router.post("/:season/plan", async (req, res) => {
  const s = req.params.season,
    { teams, start, gap, capacity, mode, confirm } = req.body || {};
  check(
    id(s) &&
      Array.isArray(teams) &&
      teams.length <= 32 &&
      teams.every(id) &&
      new Set(teams).size === teams.length,
    "Invalid teams",
  );
  check(
    ["single", "double", "playoff"].includes(mode) &&
      Number.isInteger(gap) &&
      gap > 0 &&
      gap <= 365 &&
      Number.isInteger(capacity) &&
      capacity > 0 &&
      capacity <= 16 &&
      typeof start === "string" &&
      start.endsWith("Z") &&
      Number.isFinite(Date.parse(start)),
    "Invalid schedule",
  );
  const result = await transaction(async (tx) => {
    const [[season], eligible, fixtures] = (
      await tx.request().input("s", s).query(`
 SELECT * FROM Seasons WITH(UPDLOCK,HOLDLOCK) WHERE SeasonID=@s AND Status IN ('UPCOMING','ACTIVE');
 SELECT TeamID FROM SeasonTeams WITH(HOLDLOCK) WHERE SeasonID=@s AND Status='ACTIVE';
 SELECT MatchID,Team1ID,Team2ID,MatchDate,WinnerTeamID,Stage,RoundNo,Slot FROM Matches WITH(UPDLOCK,HOLDLOCK) WHERE SeasonID=@s`)
    ).recordsets;
    check(season && season.SeasonID === s, "Season unavailable", 409);
    const stage = mode === "playoff" ? "playoff" : "league";
    const previous = fixtures.filter((m) => m.Stage === "playoff");
    const { round, seeds } =
      mode === "playoff"
        ? playoff(teams, previous)
        : { round: 1, seeds: teams };
    check(
      seeds.length >= 2 &&
        seeds.every((t) => eligible.some((e) => e.TeamID === t)),
      "Select registered teams",
    );
    const schedule =
      mode === "playoff"
        ? [seeds.flatMap((t, i) => (i % 2 ? [] : [[t, seeds[i + 1]]]))]
        : rounds(seeds, mode === "double");
    const rows = [];
    let day = 0;
    for (const [r, pairs] of schedule.entries()) {
      for (const [slot, [a, b]] of pairs.entries()) {
        const date = new Date(
          Date.parse(start) + (day + Math.floor(slot / capacity)) * 86400000,
        );
        check(
          date >= season.StartDate &&
            date.getTime() < season.EndDate.getTime() + 86400000,
          "Outside season",
        );
        if (stage === "playoff")
          check(
            previous.every((m) => m.MatchDate < date),
            "Choose a later playoff date",
          );
        if (stage === "league")
          check(
            !fixtures.some(
              (m) =>
                m.Stage === "league" &&
                [a, b].includes(m.Team1ID) &&
                [a, b].includes(m.Team2ID),
            ),
            "Pair already scheduled",
            409,
          );
        rows.push({
          a,
          b,
          date: date.toISOString(),
          round: r + round,
          slot: slot + 1,
          stage,
          format: season.Format,
        });
      }
      day += Math.ceil(pairs.length / capacity) - 1 + gap;
    }
    const data = JSON.stringify(rows);
    const hash = createHash("sha256")
      .update(s + data)
      .digest("hex");
    const query = () => tx.request().input("data", data).input("s", s);
    const source =
      "OPENJSON(@data) WITH(a varchar(10),b varchar(10),date datetime,[round] int,slot int,stage varchar(12),format varchar(10))";
    const conflict = await query().query(
      `SELECT TOP 1 MatchID FROM Matches m WITH(UPDLOCK,HOLDLOCK) JOIN ${source} x ON m.MatchDate=x.date AND (m.Team1ID IN(x.a,x.b) OR m.Team2ID IN(x.a,x.b))`,
    );
    check(!conflict.recordset.length, "Time conflict", 409);
    if (confirm) {
      check(confirm === hash, "Preview changed", 409);
      await query()
        .query(`INSERT Matches(MatchID,SeasonID,Team1ID,Team2ID,MatchDate,Format,Stage,RoundNo,Slot)
 SELECT LEFT(REPLACE(CONVERT(varchar(36),NEWID()),'-',''),20),@s,a,b,date,format,stage,[round],slot FROM ${source}`);
      await audit(tx, req, "schedule." + mode, s);
    }
    return { rows, hash };
  });
  res.json(result);
});
module.exports = { router, rounds, playoff };
