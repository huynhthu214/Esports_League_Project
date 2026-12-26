const { createHash } = require("node:crypto");
const { getPool } = require("../config/db");

function check(ok, publicMessage, status = 400) {
  if (!ok) throw Object.assign(Error(publicMessage), { publicMessage, status });
}
const id = (x) => typeof x === "string" && /^[A-Za-z0-9_-]{1,10}$/.test(x);
function validate(body, m, roster) {
  check(
    body.season_id === m.SeasonID && body.format === m.Format,
    "Season or format mismatch",
  );
  const seen = new Set();
  check(
    Array.isArray(body.teams) && body.teams.length === 2,
    "Expected two teams",
  );
  const teams = body.teams.map((t, i) => {
    check(t?.team_id === (i ? m.Team2ID : m.Team1ID), "Match team mismatch");
    check(Number.isInteger(t.score) && t.score >= 0, "Invalid score");
    check(
      Array.isArray(t.players) && t.players.length === 5,
      "Select five players per team",
    );
    const players = t.players.map((p) => {
      check(
        id(p?.player_id) &&
          !seen.has(p.player_id) &&
          roster.some(
            (r) => r.PlayerID === p.player_id && r.TeamID === t.team_id,
          ),
        "Invalid or duplicate roster player",
      );
      seen.add(p.player_id);
      const { player_id, hero, position, kills, deaths, assists, gold } = p;
      check(
        [kills, deaths, assists, gold].every(
          (n) => Number.isInteger(n) && n >= 0 && n <= 1000000,
        ),
        "Invalid performance",
      );
      check(
        [position, hero].every((v) => typeof v === "string" && v.length <= 50),
        "Invalid hero or position",
      );
      return {
        player_id,
        hero,
        position,
        kills,
        deaths,
        assists,
        gold,
        kda: (kills + assists) / Math.max(1, deaths),
      };
    });
    return { team_id: t.team_id, score: t.score, result: t.result, players };
  });
  const [win, loss] = [...teams].sort((a, b) => b.score - a.score);
  check(
    win.score === { BO1: 1, BO3: 2, BO5: 3 }[m.Format] &&
      loss.score < win.score,
    "Invalid series score",
  );
  check(
    win.team_id === body.winner_team_id &&
      win.result === "WIN" &&
      loss.result === "LOSS",
    "Winner mismatch",
  );
  const extra = {};
  if (body.mvp) {
    check(seen.has(body.mvp), "MVP must be in lineup");
    extra.mvp = body.mvp;
  }
  if (body.duration_minutes != null) {
    check(
      Number.isInteger(body.duration_minutes) &&
        body.duration_minutes > 0 &&
        body.duration_minutes <= 1440,
      "Invalid duration",
    );
    extra.duration_minutes = body.duration_minutes;
  }
  if (body.games != null) {
    check(
      Array.isArray(body.games) && body.games.length === win.score + loss.score,
      "Game count mismatch",
    );
    const totals = new Map();
    let wins = 0;
    extra.games = body.games.map((g, i) => {
      check(
        g &&
          teams.some((t) => t.team_id === g.winner) &&
          Array.isArray(g.players) &&
          g.players.length === seen.size,
        "Invalid game",
      );
      if (g.winner === win.team_id) wins++;
      check(
        i === body.games.length - 1 || wins < win.score,
        "Series already decided",
      );
      const used = new Set();
      const players = g.players.map((p) => {
        check(
          seen.has(p?.player_id) && !used.has(p.player_id),
          "Invalid game player",
        );
        used.add(p.player_id);
        const line = { player_id: p.player_id },
          sum = totals.get(p.player_id) || {};
        for (const k of ["kills", "deaths", "assists", "gold"]) {
          check(Number.isInteger(p[k]) && p[k] >= 0, "Invalid game line");
          line[k] = p[k];
          sum[k] = (sum[k] || 0) + p[k];
        }
        totals.set(p.player_id, sum);
        return line;
      });
      return { winner: g.winner, players };
    });
    check(wins === win.score, "Game winner mismatch");
    for (const p of teams.flatMap((t) => t.players))
      check(
        Object.entries(totals.get(p.player_id)).every(([k, n]) => p[k] === n),
        "Series totals mismatch",
      );
  }
  return {
    ...extra,
    teams,
    winner_team_id: win.team_id,
    loser_team_id: loss.team_id,
    win_score: win.score,
    lose_score: loss.score,
  };
}

async function transaction(work) {
  const tx = getPool().transaction();
  await tx.begin();
  try {
    const result = await work(tx);
    await tx.commit();
    return result;
  } catch (e) {
    await tx.rollback().catch(() => {});
    throw e;
  }
}
async function submit(req, res) {
  const body = req.body;
  const key = req.get("Idempotency-Key");
  check(
    typeof key === "string" && /^[\w-]{8,100}$/.test(key),
    "Idempotency-Key required",
  );
  check(
    typeof body?.match_id === "string" && /^[\w-]{1,20}$/.test(body.match_id),
    "Invalid match ID",
  );
  const digest = createHash("sha256")
    .update(JSON.stringify(body))
    .digest("hex");
  const actor = req.user.userId;
  const result = await transaction(async (tx) => {
    const prior = (
      await tx.request().input("key", key).query(`
      SELECT EventId,State,Revision,Digest,Actor FROM Outbox WITH(UPDLOCK,HOLDLOCK) WHERE RequestKey=@key`)
    ).recordset[0];
    if (prior) {
      check(
        prior.Digest === digest && prior.Actor === actor,
        "Key reused",
        409,
      );
      return {
        EventId: prior.EventId,
        State: prior.State,
        Revision: prior.Revision,
      };
    }
    const m = (
      await tx.request().input("id", body.match_id).query(`
      SELECT m.* FROM Seasons s WITH(UPDLOCK,HOLDLOCK) JOIN Matches m WITH(UPDLOCK,HOLDLOCK) ON s.SeasonID=m.SeasonID
      WHERE MatchID=@id AND s.Status='ACTIVE' AND CAST(m.MatchDate AS date) BETWEEN s.StartDate AND s.EndDate
      AND 2=(SELECT COUNT(*) FROM SeasonTeams st WITH(HOLDLOCK) WHERE st.SeasonID=s.SeasonID
        AND st.Status='ACTIVE' AND st.TeamID IN(m.Team1ID,m.Team2ID))`)
    ).recordset[0];
    check(
      m && m.MatchID === body.match_id,
      "Eligible scheduled match required",
      409,
    );
    check((body.revision ?? 0) === m.Revision, "Refresh match revision", 409);
    if (m.Stage === "playoff") {
      const next = await tx
        .request()
        .input("s", m.SeasonID)
        .input("r", m.RoundNo)
        .query(
          "SELECT TOP 1 MatchID FROM Matches WHERE SeasonID=@s AND Stage='playoff' AND RoundNo>@r",
        );
      check(
        !next.recordset.length,
        "Next playoff round already published",
        409,
      );
    }
    const cancel = body.cancel === true;
    let stats;
    if (cancel) {
      check(
        m.WinnerTeamID &&
          typeof body.reason === "string" &&
          body.reason.trim() &&
          body.reason.length <= 200,
        "Result and reason required",
      );
      stats = { teams: [], winner_team_id: null, cancelled: true };
    } else {
      const roster = await tx
        .request()
        .input("s", m.SeasonID)
        .input("d", m.MatchDate).query(`
        SELECT PlayerID,TeamID FROM Rosters WITH(HOLDLOCK) WHERE SeasonID=@s AND JoinDate<=CAST(@d AS date)
        AND (LeaveDate>CAST(@d AS date) OR (LeaveDate IS NULL AND Status='ACTIVE'))`);
      stats = validate(body, m, roster.recordset);
    }
    const payload = {
      ...stats,
      match_id: m.MatchID,
      match_date: m.MatchDate,
      season_id: m.SeasonID,
      format: m.Format,
      venue: m.Venue,
      revision: m.Revision + 1,
    };
    const r = await tx
      .request()
      .input("id", m.MatchID)
      .input("s", m.SeasonID)
      .input("a", stats.teams[0]?.score ?? 0)
      .input("b", stats.teams[1]?.score ?? 0)
      .input("w", stats.winner_team_id)
      .input("mvp", stats.mvp ?? null)
      .input("duration", stats.duration_minutes ?? null)
      .input("key", key)
      .input("digest", digest)
      .input("actor", actor)
      .input("request", req.requestId)
      .input("payload", JSON.stringify(payload))
      .input("reason", cancel ? body.reason : null).query(`
      UPDATE Matches SET DurationMinutes=@duration,MVPPlayerID=@mvp,Team1Score=@a,Team2Score=@b,WinnerTeamID=@w,Revision=Revision+1 WHERE MatchID=@id;
      EXEC RebuildStandings @s;
      INSERT AuditLog(Actor,Action,Resource,RequestId,Reason) VALUES(@actor,IIF(@w IS NULL,'result.revoke','result.save'),@id,@request,@reason);
      INSERT Outbox(RequestKey,Digest,Actor,MatchID,Revision,Payload)
      OUTPUT inserted.EventId,inserted.State,inserted.Revision
      SELECT @key,@digest,@actor,@id,Revision,@payload FROM Matches WHERE MatchID=@id;`);
    return r.recordset[0];
  });
  res.status(result.State === "completed" ? 200 : 202).json(result);
}
module.exports = { submit, validate, transaction, check, id };
