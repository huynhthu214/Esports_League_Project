const { test } = require("node:test");
const assert = require("node:assert/strict");
const { rounds, playoff } = require("../routes/competition");
const { compare } = require("../routes/center");
for (const n of [2, 3, 4, 7, 8, 31, 32])
  test("unique pairings for " + n, () => {
    const teams = Array.from({ length: n }, (_, i) => "T" + i);
    const r = rounds(teams);
    for (const row of r)
      assert.equal(new Set(row.flat()).size, 2 * Math.floor(n / 2));
    assert.equal(
      new Set(r.flat().map((pair) => pair.sort().join("-"))).size,
      (n * (n - 1)) / 2,
    );
    assert.equal(
      new Set(
        rounds(teams, true)
          .flat()
          .map((pair) => pair.join("-")),
      ).size,
      n * (n - 1),
    );
  });
test("playoff seeds follow slots and require winners", () => {
  const last = [
    { RoundNo: 1, Slot: 2, WinnerTeamID: "B" },
    { RoundNo: 1, Slot: 1, WinnerTeamID: "A" },
  ];
  assert.deepEqual(playoff([], last), { round: 2, seeds: ["A", "B"] });
  last[0].WinnerTeamID = null;
  assert.throws(() => playoff([], last));
  assert.throws(() => playoff(["A", "B", "C"], []));
});
test("projection mismatch categories", () => {
  const d = { match_id: "m", season_id: "s", revision: 2 };
  const errors = compare(
    [{ MatchID: "m", SeasonID: "a", WinnerTeamID: "A", Revision: 1 }],
    [d, d],
  );
  assert.deepEqual(
    errors.map((e) => e.type),
    ["duplicate", "season", "revision", "winner", "team"],
  );
});
