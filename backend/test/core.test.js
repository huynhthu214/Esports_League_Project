const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { validate } = require("../services/results");
const sid = randomUUID().slice(0, 7);
const ids = ["a" + sid, "b" + sid];
const teams = ids.map((team_id, i) => ({
  team_id,
  result: i ? "LOSS" : "WIN",
  score: i ? 1 : 2,
  players: Array.from({ length: 5 }, (_, n) => ({
    player_id: team_id + n,
    hero: "Test",
    position: "Top",
    kills: 2,
    deaths: 0,
    assists: 1,
    gold: 300,
  })),
}));
const fixture = {
  season_id: sid,
  match_id: sid,
  team1: ids[0],
  team2: ids[1],
  format: "BO3",
  date: "2026-06-01T10:00:00Z",
};
const body = { ...fixture, teams, winner_team_id: ids[0] };
const roster = teams.flatMap((t) =>
  t.players.map((p) => ({ PlayerID: p.player_id, TeamID: t.team_id })),
);
const match = {
  SeasonID: sid,
  Team1ID: ids[0],
  Team2ID: ids[1],
  Format: "BO3",
};
test("series, roster and KDA", () => {
  assert.equal(validate(body, match, roster).teams[0].players[0].kda, 3);
  assert.throws(
    () => validate({ ...body, winner_team_id: "other" }, match, roster),
    /Winner/,
  );
  assert.throws(
    () =>
      validate({ ...body, format: "BO5" }, { ...match, Format: "BO5" }, roster),
    /score/,
  );
  assert.throws(() => validate(body, match, []), /roster/);
  const bad = structuredClone(body);
  bad.teams[0].score = 3;
  assert.throws(() => validate(bad, match, roster), /score/);
  bad.teams[0].players[1] = bad.teams[0].players[0];
  assert.throws(() => validate(bad, match, roster), /duplicate/);
});
test(
  "SQL + HTTP + Mongo recovery",
  {
    skip:
      process.env.RUN_DB !== "1" && "Set RUN_DB=1 on isolated EsportsV2_Test",
  },
  async (t) => {
    const db = require("../config/db");
    assert.equal(db.sqlConfig.database, "EsportsV2_Test");
    assert.equal(db.sqlConfig.server, "127.0.0.1");
    assert.match(
      process.env.MONGODB_URI,
      /^mongodb:\/\/127\.0\.0\.1:\d+\/EsportsV2_Test$/,
    );
    const pool = await db.connectSQL();
    let testUser;
    t.after(async () => {
      try {
        if (testUser)
          await pool
            .request()
            .input("id", testUser)
            .query("UPDATE Users SET Role='FAN' WHERE UserID=@id");
      } finally {
        await db.close();
      }
    });
    assert.ok(await db.connectMongo());
    const app = require("../server");
    const server = app.listen(0, "127.0.0.1");
    t.after(() => server.close());
    await require("node:events").once(server, "listening");
    let token = "";
    async function call(path, data, status, key = randomUUID()) {
      const r = await fetch(
        "http://127.0.0.1:" + server.address().port + "/api/v1/" + path,
        {
          method: data ? "POST" : "GET",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + token,
            "Idempotency-Key": key,
          },
          body: data ? JSON.stringify(data) : undefined,
        },
      );
      const text = await r.text();
      if (Array.isArray(status)) {
        assert.ok(status.includes(r.status), path + " " + r.status);
        return r.status;
      }
      assert.equal(r.status, status, path + " " + text.slice(0, 90));
      if (text.startsWith("{")) return JSON.parse(text);
    }
    const credentials = { username: "test" + sid, password: randomUUID() };
    assert.equal((await call("health", null, 200)).status, "ok");
    await call("analytics/predict", null, 401);
    await call("auth/register", { ...credentials, role: "ADMIN" }, 400);
    await call("auth/register", credentials, 201);
    await call("auth/login", { ...credentials, password: "wrong" }, 401);
    const fan = await call("auth/login", credentials, 200);
    assert.equal(fan.user.role, "FAN");
    testUser = fan.user.userId;
    token = fan.token;
    await call("admin/matches", body, 403);
    await call("analytics/predict", null, 403);
    await pool
      .request()
      .input("id", fan.user.userId)
      .query("UPDATE Users SET Role='ADMIN' WHERE UserID=@id");
    token = (await call("auth/login", credentials, 200)).token;
    await call(
      "admin/seasons",
      {
        seasonId: sid,
        seasonName: sid,
        startDate: "2026-01-01",
        endDate: "2035-12-31",
        maxTeams: 4,
      },
      201,
    );
    for (const team of teams) {
      await call(
        "ops/teams",
        { teamId: team.team_id, name: team.team_id },
        201,
      );
      for (const p of team.players)
        await call(
          "admin/players",
          {
            playerId: p.player_id,
            nickname: p.player_id,
            position: p.position,
          },
          201,
        );
    }
    const rosterRequest = (team) => ({
      seasonId: sid,
      teamId: team.team_id,
      playerIds: team.players.map((p) => p.player_id),
    });
    await call("admin/rosters", rosterRequest(teams[0]), 409);
    await call("admin/season-teams", { seasonId: sid, teamIds: ids }, 200);
    await call("admin/season-teams", { seasonId: sid, teamIds: ids }, 409);
    for (const team of teams)
      await call("admin/rosters", rosterRequest(team), 201);
    await call("admin/rosters", rosterRequest(teams[0]), 409);
    await call(
      "admin/season-teams",
      { seasonId: sid, teamIds: ["c" + sid, "d" + sid, "e" + sid] },
      409,
    );
    await call("ops/activate", { season: sid }, 200);
    fixture.date = new Date().toISOString();
    await call("ops/schedule", fixture, 201);
    await call("ops/schedule", fixture, 409);
    assert.equal(
      (await call("ops/fixtures?season=" + sid, null, 200)).matches[0].players
        .length,
      10,
    );
    if (process.env.RUN_BROWSER === "1")
      await (
        await import("../../frontend/e2e.mjs")
      ).browserTest(credentials, sid, server.address().port);
    const key = randomUUID();
    const event = await call("admin/matches", body, 202, key);
    assert.deepEqual(await call("admin/matches", body, 202, key), event);
    await call("admin/matches", body, 409);
    const wins = async () =>
      (
        await pool
          .request()
          .input("s", sid)
          .query(
            "SELECT Wins FROM TeamStandings WHERE SeasonID=@s ORDER BY TeamID",
          )
      ).recordset.map((r) => r.Wins);
    assert.deepEqual(await wins(), [1, 0]);
    const { tick, deliver } = require("../jobs/worker");
    const check = () => call("ops/check?season=" + sid, null, 200);
    const flush = async (send) => {
      for (let n = 0; n < 20 && (await tick(send)); n++) {}
    };
    let old;
    await flush(async (e) => {
      if (e.MatchID !== sid) return deliver(e);
      old = e;
      throw Error("simulated outage");
    });
    assert.equal((await check()).issues[0].type, "missing");
    await pool
      .request()
      .input("id", sid)
      .query("UPDATE Outbox SET Due=sysutcdatetime() WHERE MatchID=@id");
    await pool
      .request()
      .input("id", sid)
      .query("UPDATE Outbox SET Attempts=4 WHERE MatchID=@id");
    await tick(async () => {
      throw Error("last attempt");
    });
    await call("ops/jobs/" + event.EventId + "/retry", {}, 202);
    await call("ops/jobs/" + event.EventId + "/retry", {}, 409);
    await flush();
    assert.deepEqual(await check(), { issues: [], standings: [] });
    assert.equal(
      (await call("ops/integrity?season=" + sid, null, 200)).stale.length,
      10,
    );
    await call("ops/rebuild", { season: sid, confirm: sid }, 200);
    assert.deepEqual(
      (await call("ops/integrity?season=" + sid, null, 200)).stale,
      [],
    );
    await call("ops/overview", null, 200);
    await call("league/" + sid, null, 200);
    const edit = {
      ...body,
      revision: 1,
      winner_team_id: ids[1],
      teams: teams.map((t, i) => ({
        ...t,
        score: i ? 2 : 0,
        result: i ? "WIN" : "LOSS",
      })),
    };
    await call("admin/matches", edit, 202);
    assert.deepEqual(await wins(), [0, 1]);
    await flush();
    await deliver(old);
    await deliver(old);
    const detail = (await call("admin/matches/" + sid + "/detail", null, 200))
      .data;
    assert.equal(detail.teams[1].players.length, 5);
    assert.equal(detail.teams[1].result, "WIN");
    await call("admin/leaderboards/teams?seasonId=" + sid, null, 200);
    await call(
      "analytics/compare?p1=" +
        roster[0].PlayerID +
        "&p2=" +
        roster[1].PlayerID,
      null,
      200,
    );
    await call("analytics/h2h?team1=" + ids[0] + "&team2=" + ids[1], null, 200);
    assert.deepEqual(await check(), { issues: [], standings: [] });
    if (process.env.RUN_PYTHON === "1") {
      require("node:child_process").execFileSync("python", [
        "../integration_scripts/sync_standings.py",
        sid,
      ]);
      const stats = await pool
        .request()
        .input("s", sid)
        .query("SELECT TotalMatches FROM PlayerSeasonStats WHERE SeasonID=@s");
      assert.equal(stats.recordset.length, 10);
      assert.ok(stats.recordset.every((r) => r.TotalMatches === 1));
    }
    await call(
      "admin/matches",
      { match_id: sid, cancel: true, reason: "fixture", revision: 2 },
      202,
    );
    await flush();
    assert.deepEqual(await wins(), [0, 0]);
    assert.deepEqual(await check(), { issues: [], standings: [] });
    const transfer = {
      seasonId: sid,
      playerId: teams[0].players[0].player_id,
      fromTeamId: ids[0],
      toTeamId: ids[1],
    };
    const statuses = await Promise.all(
      [1, 2].map(() => call("admin/transfers", transfer, [200, 409])),
    );
    assert.deepEqual(statuses.sort(), [200, 409]);
    const history = await pool
      .request()
      .input("s", sid)
      .query("SELECT PlayerID FROM TransferHistory WHERE SeasonID=@s");
    assert.equal(history.recordset.length, 1);
    await db
      .getMongoDb()
      .collection("match_stats")
      .insertOne({
        match_id: "orphan" + sid,
        season_id: sid,
        revision: 1,
        teams: [],
      });
    assert.equal((await check()).issues[0].type, "orphan");
    if (process.env.PORTFOLIO === "1") {
      const { portfolio } = await import("../../frontend/portfolio.mjs");
      await (
        await import("../../frontend/e2e.mjs")
      ).browserTest(credentials, sid, server.address().port, (page, root) =>
        portfolio(page, root, call, tick),
      );
    }
  },
);

test("game metrics, MVP, duration and final score", () => {
  const games = [ids[0], ids[1], ids[0]].map((winner, i) => ({
    winner,
    players: teams.flatMap((t) =>
      t.players.map((p) => ({ ...p, kills: i ? 0 : 2, assists: i ? 0 : 1, gold: 100 })),
    ),
  }));
  const complete = {
    ...body,
    games,
    duration_minutes: 46,
    mvp: roster[0].PlayerID,
  };
  assert.equal(validate(complete, match, roster).games.length, 3);
  assert.throws(
    () => validate({ ...complete, mvp: "unknown" }, match, roster),
    /MVP/,
  );
  assert.throws(
    () => validate({ ...complete, duration_minutes: -1 }, match, roster),
    /duration/,
  );
  assert.throws(
    () => validate({ ...complete, games: games.slice(1) }, match, roster),
    /count/,
  );
  games[1].players[0].kills = 10;
  assert.throws(() => validate(complete, match, roster), /totals/);
});
