import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";

export async function portfolio(page, root, call, tick) {
  const code = randomUUID().slice(0, 5).toUpperCase(),
    s = "V" + code;
  const teams = ["Nova", "Orion", "Rift", "Zenith"].map((name, i) => ({
    name: name + " " + code,
    teamId: name[0] + code,
    players: Array.from({ length: 5 }, (_, j) => ({
      playerId: name[0] + code + j,
      nickname: ["Ember", "Gale", "Echo", "Iris", "Lux"][j] + i + code,
      position: ["Top", "Jungle", "Mid", "ADC", "Support"][j],
    })),
  }));
  const folder = root + "../docs/screenshots/v2/";
  await mkdir(folder, { recursive: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  page.setDefaultTimeout(25000);
  page.on("pageerror", (e) =>
    console.log("UI exception", e.message.slice(0, 110)),
  );
  page.on("dialog", (d) => d.accept());
  const loc = (q) => page.locator(q);
  const go = async (path) => {
    await page.goto("http://localhost:5173" + path);
    await loc(".hubcontent").waitFor();
  };
  const click = (text) => page.getByText(text, { exact: true }).first().click();
  const fill = (name, value) =>
    loc("[name='" + name + "']").fill(String(value));
  const shot = async (name, selector) => {
    await loc(selector).first().waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: folder + name + ".png" });
  };
  async function post(path, action) {
    const [r] = await Promise.all([
      page.waitForResponse(
        (r) => r.request().method() === "POST" && r.url().endsWith(path),
      ),
      action(),
    ]);
    assert.ok(r.ok(), path + " " + r.status());
  }
  const submit = () => loc("button[type=submit]").last().click();
  const date = (n) =>
    new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  console.log("Portfolio: registration");
  await go("/admin/season");
  await fill("seasonId", s);
  await fill("seasonName", "Aurora Invitational · " + code);
  await fill("startDate", date(2));
  await fill("endDate", date(80));
  await post("/admin/seasons", submit);
  for (const t of teams) {
    await go("/admin/teams");
    await fill("teamId", t.teamId);
    await fill("name", t.name);
    await post("/ops/teams", () => click("Tạo đội"));
    for (const p of t.players) await call("admin/players", p, 201);
  }
  await go("/admin/season-teams");
  await loc("select").first().selectOption(s);
  for (const t of teams) await loc("[data-team='" + t.teamId + "']").click();
  await post("/admin/season-teams", submit);
  for (const t of teams) {
    await go("/admin/roster");
    await loc("select").first().selectOption(s);
    await loc("select").nth(1).selectOption(t.teamId);
    for (const p of t.players)
      await loc("[aria-label='" + p.playerId + "']")
        .locator("xpath=ancestor::label")
        .click();
    await post("/admin/rosters", submit);
  }
  await go("/admin/tournaments");
  await loc("select[aria-label]").selectOption(s);
  await page.getByRole("button", { name: "Bắt đầu", exact: true }).click();
  await post("/ops/activate", () => click("Xác nhận"));
  console.log("Portfolio: schedule");
  await go("/admin/schedule");
  await loc("select[aria-label]").selectOption(s);
  await fill("start", date(3) + "T15:00");
  await post("/" + s + "/plan", () => click("Xem trước lịch"));
  await click("Lưu lịch");
  await post("/" + s + "/plan", () => click("Xác nhận"));
  const get = () => call("league/" + s, null, 200);
  const league = await get();
  assert.equal(league.matches.length, 6);
  const m = league.matches[0];
  const lines = (match) =>
    [match.Team1ID, match.Team2ID].map((team_id, i) => ({
      team_id,
      result: i ? "LOSS" : "WIN",
      score: i ? 1 : 2,
      players: teams
        .find((t) => t.teamId === team_id)
        .players.map((p, j) => ({
          player_id: p.playerId,
          position: p.position,
          hero: "",
          kills: 7 - j,
          deaths: j + 1,
          assists: j + 3,
          gold: 10200 + j * 1200,
        })),
    }));
  await go("/admin/match");
  await page.getByLabel("Mùa giải", { exact: false }).first().selectOption(s);
  await loc("select")
    .filter({ has: page.locator("option", { hasText: " vs " }) })
    .first()
    .selectOption(m.MatchID);
  const sides = lines(m);
  for (const [i, side] of sides.entries()) {
    await fill(i + "score", side.score);
    for (const [j, p] of side.players.entries()) {
      const k = i + "-" + j;
      await loc("[name='" + k + "player']").selectOption(p.player_id);
      for (const f of ["kills", "deaths", "assists", "gold"])
        await fill(k + "0" + f, p[f]);
    }
  }
  await fill("duration", 68);
  await loc("[name=mvp]").selectOption(sides[0].players[0].player_id);
  await page.evaluate(() => scrollTo(0, 0));
  await shot("match-center", "fieldset");
  await post("/admin/matches", () => click("Xác nhận kết quả"));
  async function record(g) {
    await call(
      "admin/matches",
      {
        match_id: g.MatchID,
        season_id: s,
        format: g.Format,
        teams: lines(g),
        winner_team_id: g.Team1ID,
      },
      202,
    );
  }
  for (const g of league.matches.slice(1, 3)) await record(g);
  const plan = async (day) => {
    const request = {
      teams: teams.map((t) => t.teamId),
      start: date(day) + "T12:00:00Z",
      gap: 1,
      capacity: 4,
      mode: "playoff",
    };
    const url = "league/" + s + "/plan";
    const { hash } = await call(url, request, 200);
    await call(url, { ...request, confirm: hash }, 200);
  };
  await plan(15);
  const semis = (await get()).matches.filter((g) => g.Stage === "playoff");
  for (const g of semis) await record(g);
  await plan(18);
  await record(
    (await get()).matches.find((g) => g.Stage === "playoff" && g.RoundNo === 2),
  );
  await call(
    "admin/matches",
    {
      match_id: semis[0].MatchID,
      revision: 1,
      cancel: true,
      reason: "dependency check",
    },
    409,
  );
  for (let i = 0; i < 30 && (await tick()); i++) {}
  assert.equal((await get()).analytics, "current");
  await call("league/" + s + "/manage", { action: "finish" }, 409);
  await call("ops/history/" + m.MatchID, null, 200);
  await call("ops/audit", null, 200);
  await call("ops/users", null, 200);
  console.log("Portfolio: reconciliation");
  await go("/admin/data-management");
  await shot("data-management", ".metric");
  await click("Synchronization Jobs");
  await shot("sync-jobs", "tbody tr");
  await click("Data Integrity");
  await loc("select").first().selectOption(s);
  await click("Chạy đối soát");
  await click("Rebuild statistics");
  await post("/ops/rebuild", () => click("Xác nhận"));
  await loc("select").first().selectOption(s);
  await click("Chạy đối soát");
  await page.getByText("OK", { exact: true }).waitFor();
  await shot("data-integrity", "tbody");
  const q = "?season=" + s;
  await go("/standings" + q);
  await shot("team-standings", "tbody");
  assert.equal(await loc("tbody tr").count(), 4);
  await loc(".search input").fill(teams[0].teamId);
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    click("CSV"),
  ]);
  const csv = await readFile(await file.path(), "utf8");
  assert.equal(csv.split("\r\n").length, 2);
  assert.ok(csv.includes(teams[0].teamId));
  const [excel] = await Promise.all([
    page.waitForEvent("download"),
    click("Excel"),
  ]);
  const x = await import("xlsx");
  const book = x.read(await readFile(await excel.path()), { type: "buffer" });
  const exported = x.utils.sheet_to_json(book.Sheets.Report);
  assert.equal(exported.length, 1);
  assert.equal(exported[0].Team, teams[0].teamId);
  await go("/admin" + q);
  await shot("admin-dashboard", ".metrics");
  await go("/analyst" + q);
  await shot("analyst-dashboard", "progress");
  console.log("Portfolio: compare");
  await go("/analyst/compare");
  for (let n = 0; n < 2; n++)
    await loc("select").nth(n).selectOption(sides[n].players[0].player_id);
  await loc("[data-compare]").click();
  await shot("player-comparison", "canvas");
  await go("/tournaments/" + s);
  await shot("tournament", ".bracket a");
  await loc(".bracket").evaluate((el) =>
    el.parentElement.scrollIntoView({ block: "center" }),
  );
  await shot("tournament-bracket", ".bracket a");
  await go("/schedule" + q);
  await shot("match-schedule", "a.line");
  await go("/players/" + sides[0].players[0].player_id + q);
  await shot("player-profile", "tbody");
  const fan = { username: "fan" + code, password: randomUUID() };
  await call("auth/register", fan, 201);
  await click("Đăng xuất");
  await page.goto("http://localhost:5173/login");
  await fill("username", fan.username);
  await fill("password", fan.password);
  await submit();
  await page.waitForURL("http://localhost:5173/");
  await go("/matches/" + m.MatchID);
  await shot("match-detail", "details,table");
  await go("/" + q);
  await shot("home", ".hero-panel");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("mobile-view", ".hero-panel");
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.goto("http://localhost:5173/admin/data-management");
  await page.waitForURL("http://localhost:5173/");
  console.log("Portfolio flow PASS");
}
