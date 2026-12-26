import { useEffect, useState, useRef } from "react";
import api from "../../api/axiosClient";
import { CalendarDays, RefreshCw, Trophy } from "lucide-react";

const input =
  "block w-full rounded-lg border border-slate-700 bg-slate-950 p-2 text-white";
const panel = "rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4";
const button =
  "rounded-lg bg-violet-600 px-4 py-2 font-semibold text-white hover:bg-violet-500 disabled:opacity-50";
const fields = ["kills", "deaths", "assists", "gold"];

function Lineup({ team, index, players, count }) {
  return (
    <fieldset className={panel}>
      <legend className="text-lg font-bold text-blue-300">{team}</legend>
      <label>
        Ván thắng
        <input
          required
          className={input}
          type="number"
          min="0"
          max="3"
          name={index + "score"}
        />
      </label>
      {players.length < 5 && (
        <p role="alert">Cần ít nhất 5 tuyển thủ hợp lệ vào ngày thi đấu.</p>
      )}
      {Array.from({ length: 5 }, (_, i) => {
        const key = index + "-" + i;
        return (
          <div
            key={key}
            className="grid grid-cols-2 gap-2 border-t border-slate-800 pt-3 sm:grid-cols-4"
          >
            <label className="col-span-2">
              Tuyển thủ {i + 1}
              <select
                name={key + "player"}
                className={input}
                required
                defaultValue=""
              >
                <option value="">Chọn tuyển thủ</option>
                {players.map((p) => (
                  <option key={p.PlayerID} value={p.PlayerID}>
                    {p.Nickname} · {p.Position}
                  </option>
                ))}
              </select>
            </label>
            <label className="col-span-2">
              Tướng
              <input className={input} name={key + "hero"} maxLength={50} />
            </label>
            {Array.from({ length: count || 1 }, (_, g) =>
              fields.map((f) => (
                <label key={g + f} className="capitalize">
                  {count ? "G" + (g + 1) + " " : ""}
                  {f}
                  <input
                    className={input}
                    required
                    type="number"
                    min="0"
                    max="1000000"
                    name={key + g + f}
                  />
                </label>
              )),
            )}
          </div>
        );
      })}
    </fieldset>
  );
}

export default function MatchResultForm() {
  const [history, setHistory] = useState([]);
  const [count, setCount] = useState(0);
  const [seasons, setSeasons] = useState([]);
  const [season, setSeason] = useState("");
  const [data, setData] = useState(null);
  const [matchId, setMatchId] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true;
    if (matchId)
      api
        .get("/ops/history/" + matchId)
        .then((r) => {
          if (active) setHistory(r.data);
        })
        .catch(() => {
          if (active) setMessage("Không tải được lịch sử.");
        });
    return () => {
      active = false;
    };
  }, [matchId]);
  const pending = useRef({});
  const match = data?.matches.find((m) => m.MatchID === matchId);
  useEffect(() => {
    api
      .get("/admin/seasons")
      .then((r) => setSeasons(r.data.data))
      .catch(() => setMessage("Không tải được mùa giải"));
  }, []);
  useEffect(() => {
    let active = true;
    Promise.all([
      api.get("/ops/jobs"),
      api.get("/health"),
      season ? api.get("/ops/fixtures", { params: { season } }) : null,
    ])
      .then(([jobs, health, fixtures]) => {
        if (active)
          setData({
            jobs: jobs.data,
            health: health.data,
            matches: fixtures?.data.matches || [],
            teams: fixtures?.data.teams || [],
          });
      })
      .catch(() => {
        if (active) setMessage("Không tải được dữ liệu. Hãy thử làm mới.");
      });
    return () => {
      active = false;
    };
  }, [season, refresh]);
  function reload() {
    setData(null);
    setMatchId("");
    setRefresh((n) => n + 1);
  }
  async function run(action) {
    setBusy(true);
    setMessage("");
    try {
      setMessage(await action());
      reload();
    } catch (e) {
      setMessage(
        e.response?.data?.message ||
          "Yêu cầu thất bại. Kiểm tra kết nối và thử lại.",
      );
    } finally {
      setBusy(false);
    }
  }
  function save(body) {
    const json = JSON.stringify(body);
    if (pending.current.json !== json)
      pending.current = { json, key: crypto.randomUUID() };
    return run(async () => {
      const r = await api.post("/admin/matches", body, {
        headers: { "Idempotency-Key": pending.current.key },
      });
      return (
        "SQL đã ghi phiên bản " +
        r.data.Revision +
        " · Analytics " +
        r.data.State
      );
    });
  }
  function submit(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const teams = [match.Team1ID, match.Team2ID].map((team_id, index) => ({
      team_id,
      score: Number(form.get(index + "score")),
      players: Array.from({ length: 5 }, (_, i) => {
        const k = index + "-" + i;
        const player_id = form.get(k + "player");
        return {
          player_id,
          position: match.players.find((p) => p.PlayerID === player_id)
            .Position,
          hero: form.get(k + "hero"),
          ...Object.fromEntries(
            fields.map((f) => [
              f,
              Array.from({ length: count || 1 }, (_, g) =>
                Number(form.get(k + g + f)),
              ).reduce((a, b) => a + b, 0),
            ]),
          ),
        };
      }),
    }));
    const games = count
      ? Array.from({ length: count }, (_, g) => ({
          winner: form.get("winner" + g),
          players: teams.flatMap((t, index) =>
            t.players.map((p, i) => ({
              player_id: p.player_id,
              ...Object.fromEntries(
                fields.map((f) => [
                  f,
                  Number(form.get(index + "-" + i + g + f)),
                ]),
              ),
            })),
          ),
        }))
      : undefined;
    const [win, loss] = [...teams].sort((a, b) => b.score - a.score);
    if (
      win.score !== { BO1: 1, BO3: 2, BO5: 3 }[match.Format] ||
      loss.score === win.score
    )
      return setMessage("Tỷ số không hợp lệ cho " + match.Format);
    win.result = "WIN";
    loss.result = "LOSS";
    if (
      window.confirm(
        "Công bố " +
          matchId +
          " · " +
          teams.map((t) => t.team_id + " " + t.score).join(" · ") +
          "?",
      )
    )
      save({
        match_id: matchId,
        season_id: season,
        format: match.Format,
        revision: match.Revision,
        teams,
        winner_team_id: win.team_id,
        games,
        mvp: form.get("mvp") || undefined,
        duration_minutes: Number(form.get("duration")) || undefined,
      });
  }
  function schedule(e) {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.currentTarget));
    form.date = new Date(form.date).toISOString();
    if (
      window.confirm(form.team1 + " vs " + form.team2 + " · " + form.date + "?")
    )
      run(async () => {
        await api.post("/ops/schedule", { ...form, season_id: season });
        return "Đã công bố lịch đấu";
      });
  }
  return (
    <main className="mx-auto max-w-6xl space-y-5 p-4 text-sm text-slate-200">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-3 text-2xl font-bold">
          <Trophy className="text-violet-400" />
          Trung tâm trận đấu
        </h1>
        <button className={button} onClick={reload} disabled={busy}>
          <RefreshCw className="inline" size={16} /> Làm mới
        </button>
      </header>
      <p role="status" className="sticky top-2 z-10 rounded-lg bg-blue-950 p-3">
        {message ||
          (busy || !data
            ? "Đang tải…"
            : "SQL Server · online / MongoDB · " +
              (data.health.mongo ? "online" : "offline"))}
      </p>
      <details className={panel}>
        <summary className="cursor-pointer">Tạo đội tuyển</summary>
        <form
          className="grid gap-3 sm:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            const body = Object.fromEntries(new FormData(e.currentTarget));
            run(async () => {
              await api.post("/ops/teams", body);
              return "Đã tạo đội. Mở Đăng ký đội để thêm vào mùa.";
            });
          }}
        >
          <label>
            Mã đội
            <input name="teamId" className={input} required maxLength={10} />
          </label>
          <label>
            Tên đội
            <input name="name" className={input} required maxLength={100} />
          </label>
          <button className={button} disabled={busy}>
            Tạo đội
          </button>
        </form>
      </details>
      <label className="block">
        Mùa giải
        <select
          className={input}
          value={season}
          disabled={busy}
          onChange={(e) => {
            setSeason(e.target.value);
            setMessage("");
            reload();
          }}
        >
          <option value="">Chọn mùa giải</option>
          {seasons.map((s) => (
            <option key={s.SeasonID} value={s.SeasonID}>
              {s.SeasonName} · {s.Status}
            </option>
          ))}
        </select>
      </label>
      {seasons.some(
        (s) => s.SeasonID === season && s.Status === "UPCOMING",
      ) && (
        <button
          disabled={busy}
          className={button}
          onClick={() =>
            window.confirm("Bắt đầu mùa " + season + "?") &&
            run(async () => {
              await api.post("/ops/activate", { season });
              setSeasons((await api.get("/admin/seasons")).data.data);
              return "Đã bắt đầu mùa";
            })
          }
        >
          Bắt đầu mùa giải
        </button>
      )}
      {season && data && (
        <>
          <details className={panel}>
            <summary className="cursor-pointer">
              <CalendarDays className="inline" /> Tạo lịch đấu
            </summary>
            <form onSubmit={schedule} className="grid gap-3 sm:grid-cols-2">
              <label>
                Mã trận
                <input
                  required
                  pattern="[A-Za-z0-9_\-]{1,20}"
                  name="match_id"
                  className={input}
                />
              </label>
              <label>
                Giờ địa phương
                <input
                  required
                  name="date"
                  type="datetime-local"
                  className={input}
                />
              </label>
              {["team1", "team2"].map((k, i) => (
                <label key={k}>
                  Đội {i + 1}
                  <select className={input} required name={k}>
                    <option value="">Chọn đội</option>
                    {data.teams.map((t) => (
                      <option key={t.TeamID} value={t.TeamID}>
                        {t.TeamName}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
              <label>
                Thể thức
                <select className={input} name="format" defaultValue="BO3">
                  {["BO1", "BO3", "BO5"].map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
              </label>
              <button className={button} disabled={busy}>
                Công bố lịch
              </button>
            </form>
          </details>
          <label className="block">
            Kết quả
            <select
              className={input}
              value={matchId}
              onChange={(e) => {
                setHistory([]);
                setCount(0);
                setMatchId(e.target.value);
              }}
            >
              <option value="">
                {data.matches.length ? "Chọn trận" : "Chưa có lịch đấu"}
              </option>
              {data.matches.map((m) => (
                <option key={m.MatchID} value={m.MatchID}>
                  {m.MatchID} · {m.Team1ID} vs {m.Team2ID} · {m.Format} ·{" "}
                  {new Date(m.MatchDate).toLocaleString()}{" "}
                  {m.WinnerTeamID
                    ? "· " + m.Team1Score + "–" + m.Team2Score
                    : ""}
                </option>
              ))}
            </select>
          </label>
          {match && (
            <form key={matchId} onSubmit={submit} className="space-y-4">
              <div className={panel}>
                <div className="grid sm:grid-cols-3 gap-3">
                  <label>
                    Thời lượng (phút)
                    <input
                      type="number"
                      min="1"
                      max="1440"
                      name="duration"
                      className={input}
                    />
                  </label>
                  <label>
                    MVP
                    <select className={input} name="mvp">
                      <option value="">N/A</option>
                      {match.players.map((p) => (
                        <option key={p.PlayerID} value={p.PlayerID}>
                          {p.Nickname}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Thống kê
                    <select
                      className={input}
                      value={count}
                      onChange={(e) => setCount(Number(e.target.value))}
                    >
                      <option value="0">Tổng series</option>
                      {Array.from(
                        { length: Number(match.Format.at(-1)) },
                        (_, i) => (
                          <option key={i} value={i + 1}>
                            {i + 1} game
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                </div>
                {Array.from({ length: count }, (_, i) => (
                  <label key={i}>
                    Đội thắng game {i + 1}
                    <select required className={input} name={"winner" + i}>
                      <option value="">Chọn đội</option>
                      <option>{match.Team1ID}</option>
                      <option>{match.Team2ID}</option>
                    </select>
                  </label>
                ))}
                {match.Revision > 0 && (
                  <details>
                    <summary>Lịch sử kết quả</summary>
                    {history.map((j) => (
                      <p key={j.EventId}>
                        v{j.Revision} · {j.Score} · {j.State} ·{" "}
                        {new Date(j.CreatedAt).toLocaleString()}
                      </p>
                    ))}
                  </details>
                )}
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                {[match.Team1ID, match.Team2ID].map((team, i) => (
                  <Lineup
                    key={team}
                    team={team}
                    count={count}
                    index={i}
                    players={match.players.filter((p) => p.TeamID === team)}
                  />
                ))}
              </div>
              <button className={button} disabled={busy}>
                {match.WinnerTeamID
                  ? "Thay toàn bộ kết quả"
                  : "Xác nhận kết quả"}
              </button>
              {match.WinnerTeamID && (
                <button
                  type="button"
                  disabled={busy}
                  className="ml-4 text-rose-300"
                  onClick={() => {
                    const reason = window.prompt(
                      "Thu hồi kết quả và đưa trận về lịch đấu. Nhập lý do",
                    );
                    if (reason?.trim())
                      save({
                        match_id: matchId,
                        revision: match.Revision,
                        cancel: true,
                        reason,
                      });
                  }}
                >
                  Thu hồi kết quả
                </button>
              )}
            </form>
          )}
          <button
            className={button}
            disabled={busy}
            onClick={() =>
              run(async () => {
                const { data: r } = await api.get("/ops/check", {
                  params: { season },
                });
                return (
                  [
                    ...r.issues.map((i) => i.match + " · " + i.type),
                    ...r.standings.map((i) => "BXH " + i.TeamID),
                  ].join(", ") ||
                  "Không phát hiện sai lệch kết quả hoặc bảng xếp hạng"
                );
              })
            }
          >
            Đối soát mùa giải
          </button>
        </>
      )}
      <section className={panel}>
        <h2 className="text-lg font-bold">Đồng bộ gần đây · tất cả mùa</h2>
        {data && !data.jobs.length && <p>Chưa có sự kiện</p>}
        {data?.jobs.map((j) => (
          <div
            className="flex flex-wrap justify-between gap-3 border-t border-slate-800 pt-3"
            key={j.EventId}
          >
            <span>
              {j.MatchID} · v{j.Revision}
            </span>
            <span>{j.Attempts} lần</span>
            <span
              className={
                j.State === "completed" ? "text-emerald-400" : "text-amber-300"
              }
            >
              {j.State}
            </span>
            {j.State === "failed" && (
              <button
                className={button}
                disabled={busy}
                onClick={() =>
                  window.confirm("Thử lại " + j.MatchID + "?") &&
                  run(async () => {
                    await api.post("/ops/jobs/" + j.EventId + "/retry");
                    return "Đã xếp hàng";
                  })
                }
              >
                Thử lại
              </button>
            )}
          </div>
        ))}
      </section>
    </main>
  );
}
