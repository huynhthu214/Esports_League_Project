import { useState, useEffect } from "react";
import {
  Link,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";
import api from "../api/axiosClient";
import {
  DataTable,
  StatCard,
  ErrorState,
  StatusBadge,
  FilterBar,
  LoadingSkeleton,
  ChartCard,
  EmptyState,
} from "../components/Hub";
const when = (d) =>
  new Date(d).toLocaleString("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
  });
function Bracket({ matches, names }) {
  const games = matches.filter((m) => m.Stage === "playoff");
  if (!games.length) return <EmptyState />;
  const size = games.filter((m) => m.RoundNo === 1).length;
  const rounds = 1 + Math.log2(size);
  const champ = games.find((m) => m.RoundNo === rounds)?.WinnerTeamID;
  return (
    <div className="bracket scroll">
      {Array.from({ length: rounds }, (_, i) => (
        <section key={i}>
          <b>
            {{ 1: "Chung kết", 2: "Bán kết", 4: "Tứ kết" }[size / 2 ** i] ||
              "Vòng " + (i + 1)}
          </b>
          {Array.from({ length: size / 2 ** i }, (_, j) => {
            const m = games.find(
              (g) => g.RoundNo === i + 1 && g.Slot === j + 1,
            );
            if (!m)
              return (
                <div key={j} className="surface">
                  {[1, 2].map((n) => {
                    const winner = games.find(
                      (g) => g.RoundNo === i && g.Slot === j * 2 + n,
                    )?.WinnerTeamID;
                    return <p key={n}>{names[winner] || "Chờ kết quả"}</p>;
                  })}
                </div>
              );
            return (
              <Link key={j} to={"/matches/" + m.MatchID}>
                <small>
                  {when(m.MatchDate)} · {m.WinnerTeamID ? "FT" : m.Format}
                </small>
                {[1, 2].map((n) => (
                  <div
                    className="line"
                    key={n}
                    style={{
                      color:
                        m.WinnerTeamID === m["Team" + n + "ID"]
                          ? "#73efbe"
                          : "white",
                    }}
                  >
                    {names[m["Team" + n + "ID"]]}{" "}
                    <b>{m.WinnerTeamID ? m["Team" + n + "Score"] : "–"}</b>
                  </div>
                ))}
              </Link>
            );
          })}
        </section>
      ))}
      <section>
        <div className="hero-panel">
          <small>CHAMPION</small>
          <h2>{names[champ] || "Chưa xác định"}</h2>
        </div>
      </section>
    </div>
  );
}
export default function Portal() {
  const { pathname: path } = useLocation(),
    { id } = useParams(),
    [params, setParams] = useSearchParams();
  const tournament = path.startsWith("/tournaments/");
  const [list, setList] = useState(null),
    [error, setError] = useState(""),
    [data, setData] = useState(null);
  const [selectedTeam, setTeam] = useState(""),
    [selectedPlayer, setPlayer] = useState("");
  const team = path.startsWith("/teams/") ? id : selectedTeam,
    player = path.startsWith("/players/") ? id : selectedPlayer;
  const [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  const s = tournament
    ? id
    : params.get("season") ||
      list?.find((l) => l.Status === "ACTIVE")?.SeasonID ||
      list?.[0]?.SeasonID;
  const current = list?.find((l) => l.SeasonID === s);
  useEffect(() => {
    let active = true;
    api
      .get("/admin/seasons")
      .then((r) => {
        if (active) setList(r.data.data);
      })
      .catch(() => setError("Không tải được mùa giải"));
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    let active = true;
    if (s)
      Promise.all([
        api.get("/league/" + s),
        path === "/transfers"
          ? api.get("/admin/transfers", { params: { seasonId: s } })
          : null,
      ])
        .then(([a, b]) => {
          if (active) setData({ ...a.data, s, transfers: b?.data.data });
        })
        .catch(() => {
          if (active) setError("Không thể tải giải đấu.");
        });
    return () => {
      active = false;
    };
  }, [s, path]);
  const admin = path === "/admin",
    analyst = path.startsWith("/analyst"),
    home = path === "/";
  const heading = admin
    ? "Admin Console"
    : analyst
      ? "Analytics Workspace"
      : "Giải đấu";
  if (error)
    return (
      <main className="hub">
        <ErrorState>{error}</ErrorState>
      </main>
    );
  if (!list) return <LoadingSkeleton />;
  if (!list.length)
    return (
      <main className="hub">
        <h1>{heading}</h1>
        <EmptyState />
        {admin && <Link to="/admin/season">Tạo mùa đầu tiên →</Link>}
      </main>
    );
  if (path === "/tournaments")
    return (
      <main className="hub">
        <h1>Giải đấu</h1>
        <div className="cards">
          {list.map((l) => (
            <Link
              key={l.SeasonID}
              className="surface"
              to={"/tournaments/" + l.SeasonID}
            >
              <StatusBadge>{l.ArchivedAt ? "Archived" : l.Status}</StatusBadge>
              <h2>{l.SeasonName}</h2>
              {l.StartDate.slice(0, 10)} — {l.EndDate.slice(0, 10)} · {l.Format}
            </Link>
          ))}
        </div>
      </main>
    );
  if (!current) return <ErrorState>Mùa giải không tồn tại.</ErrorState>;
  if (data?.s !== s) return <LoadingSkeleton />;
  const names = Object.fromEntries(
    data.teams.map((t) => [t.TeamID, t.TeamName]),
  );
  const nicks = Object.fromEntries(
    data.players.map((p) => [p.PlayerID, p.Nickname]),
  );
  const url = "?season=" + s;
  const matches = data.matches.filter(
    (m) =>
      (!team || [m.Team1ID, m.Team2ID].includes(team)) &&
      (!from || m.MatchDate.slice(0, 10) >= from) &&
      (!to || m.MatchDate.slice(0, 10) <= to) &&
      (!player ||
        m.lines?.some((t) => t.players.some((p) => p.player_id === player))),
  );
  const done = matches.filter((m) => m.WinnerTeamID),
    upcoming = matches.filter((m) => !m.WinnerTeamID);
  const map = new Map(),
    trend = [];
  for (const m of done)
    for (const t of m.lines || [])
      for (const p of t.players) {
        if ((player && player !== p.player_id) || (team && team !== t.team_id))
          continue;
        const kda = (p.kills + p.assists) / Math.max(1, p.deaths);
        trend.push({
          Date: when(m.MatchDate),
          Team: t.team_id,
          Player: p.player_id,
          KDA: kda.toFixed(2),
        });
        const r = map.get(p.player_id) || {
          Player: p.player_id,
          Team: t.team_id,
          Played: 0,
          Kills: 0,
          Deaths: 0,
          Assists: 0,
          KDA: 0,
          Wins: 0,
        };
        r.Team = t.team_id;
        r.Played++;
        r.Kills += p.kills;
        r.Deaths += p.deaths;
        r.Assists += p.assists;
        r.KDA += kda;
        r.Wins += Number(t.result === "WIN");
        map.set(p.player_id, r);
      }
  const stats = [...map.values()]
    .map((r) => ({
      ...r,
      KDA: Number((r.KDA / r.Played).toFixed(2)),
      WinRate: ((100 * r.Wins) / r.Played).toFixed(1) + "%",
    }))
    .sort((a, b) => b.KDA - a.KDA);
  const standings = data.teams
    .map((t) => {
      const games = done.filter((m) =>
          [m.Team1ID, m.Team2ID].includes(t.TeamID),
        ),
        wins = games.filter((m) => m.WinnerTeamID === t.TeamID).length;
      return {
        Team: t.TeamID,
        Played: games.length,
        Wins: wins,
        Losses: games.length - wins,
        Points: wins * 3,
        WinRate: games.length
          ? ((100 * wins) / games.length).toFixed(1) + "%"
          : null,
        Diff: games.reduce(
          (a, m) =>
            a +
            (m.Team1Score - m.Team2Score) * (m.Team1ID === t.TeamID ? 1 : -1),
          0,
        ),
      };
    })
    .filter((r) => !team || team === r.Team)
    .sort(
      (a, b) =>
        b.Points - a.Points ||
        parseFloat(b.WinRate || 0) - parseFloat(a.WinRate || 0) ||
        b.Diff - a.Diff,
    );
  const render = {
    Team: (v) => <Link to={"/teams/" + v + url}>{names[v] || v}</Link>,
    Player: (v) => <Link to={"/players/" + v + url}>{nicks[v] || v}</Link>,
  };
  const fixtures = (title, rows, limit = rows.length) => (
    <ChartCard title={title}>
      {!rows.length && <EmptyState />}
      {rows.slice(0, limit).map((m) => (
        <Link key={m.MatchID} className="line" to={"/matches/" + m.MatchID}>
          <small>
            {when(m.MatchDate)} · {m.Format}
          </small>
          <b>
            {names[m.Team1ID]}{" "}
            {m.WinnerTeamID ? m.Team1Score + " : " + m.Team2Score : "vs"}{" "}
            {names[m.Team2ID]}
          </b>
          <StatusBadge>
            {m.WinnerTeamID ? "completed" : "scheduled"}
          </StatusBadge>
        </Link>
      ))}
    </ChartCard>
  );
  const board = (
    <ChartCard title="Bảng xếp hạng">
      <DataTable name={"standings-" + s} rows={standings} render={render} />
    </ChartCard>
  );
  const leaders = (
    <ChartCard title="Hiệu suất tuyển thủ">
      <DataTable name={"players-" + s} rows={stats} render={render} />
    </ChartCard>
  );
  const title = analyst
    ? heading
    : team
      ? names[team]
      : player
        ? nicks[player]
        : {
            "/matches": "Kết quả",
            "/schedule": "Lịch thi đấu",
            "/transfers": "Chuyển nhượng",
            "/leaderboard/players": "Tuyển thủ",
            "/standings": "Xếp hạng",
          }[path] || heading;
  const overview = home || admin || analyst || tournament;
  return (
    <main className="hub">
      {home || tournament ? (
        <section className="hero-panel">
          <small>FEATURED TOURNAMENT · {current.Format}</small>
          <h1>{current.SeasonName}</h1>
          <div className="line">
            <StatusBadge>{current.Status}</StatusBadge>
            <Link to={"/tournaments/" + s}>Lịch & Playoff →</Link>
          </div>
        </section>
      ) : (
        <h1>{title || "N/A"}</h1>
      )}
      {!tournament && (
        <FilterBar>
          <select
            aria-label="Mùa giải"
            value={s}
            onChange={(e) => {
              setParams({ season: e.target.value });
              if (analyst) {
                setTeam("");
                setPlayer("");
              }
            }}
          >
            {list.map((l) => (
              <option key={l.SeasonID} value={l.SeasonID}>
                {l.SeasonName}
              </option>
            ))}
          </select>
          {analyst && (
            <>
              <select
                aria-label="Đội"
                value={team}
                onChange={(e) => setTeam(e.target.value)}
              >
                <option value="">Tất cả đội</option>
                {Object.entries(names).map(([k, v]) => (
                  <option value={k} key={k}>
                    {v}
                  </option>
                ))}
              </select>
              <select
                aria-label="Tuyển thủ"
                value={player}
                onChange={(e) => setPlayer(e.target.value)}
              >
                <option value="">Tất cả tuyển thủ</option>
                {Object.entries(nicks).map(([k, v]) => (
                  <option value={k} key={k}>
                    {v}
                  </option>
                ))}
              </select>
              <label>
                Từ (UTC)
                <input
                  type="date"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </label>
              <label>
                Đến (UTC)
                <input
                  type="date"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </label>
            </>
          )}
          <StatusBadge>{data.analytics}</StatusBadge>
          <small>{when(data.updated)}</small>
        </FilterBar>
      )}
      {data.analytics !== "current" && (
        <p className="notice">Thống kê chỉ gồm trận đã đồng bộ.</p>
      )}
      {overview && (
        <>
          <div className="metrics">
            {[
              ["Giải đấu", list.length],
              ["Đội", data.teams.length],
              ["Tuyển thủ", Object.keys(nicks).length],
              ["Đã đấu", done.length],
              ["Lịch đấu", upcoming.length],
              [
                "KDA trung bình",
                trend.length
                  ? (
                      trend.reduce((a, b) => a + Number(b.KDA), 0) /
                      trend.length
                    ).toFixed(2)
                  : null,
              ],
            ].map(([k, v]) => (
              <StatCard key={k} title={k} value={v} />
            ))}
          </div>
          {admin && (
            <FilterBar>
              <Link to="/admin/tournaments">Quản lý giải →</Link>
              <Link to="/admin/match">Trung tâm trận đấu →</Link>
              <Link to="/admin/data-management">Data Management Center →</Link>
            </FilterBar>
          )}
          {tournament && (
            <ChartCard title="Playoff · Single Elimination">
              <Bracket matches={matches} names={names} />
            </ChartCard>
          )}
          {analyst && (
            <div className="cards">
              <ChartCard title="Tỉ lệ thắng">
                {standings.slice(0, 8).map((r) => (
                  <div key={r.Team}>
                    {names[r.Team]} · {r.WinRate || "N/A"}
                    <progress max="100" value={parseFloat(r.WinRate || 0)} />
                  </div>
                ))}
              </ChartCard>
              <ChartCard title="Phân bố trận đấu">
                {["BO1", "BO3", "BO5"].map((f) => (
                  <div key={f}>
                    {f} · {matches.filter((m) => m.Format === f).length}
                    <progress
                      max={matches.length || 1}
                      value={matches.filter((m) => m.Format === f).length}
                    />
                  </div>
                ))}
              </ChartCard>
            </div>
          )}
          <div className="cards">
            {fixtures("Lịch sắp tới", upcoming, 5)}
            {fixtures("Kết quả gần đây", [...done].reverse(), 5)}
          </div>
          {board}
          {leaders}
        </>
      )}
      {(analyst || path.startsWith("/players/")) && (
        <ChartCard title="KDA theo trận">
          <DataTable rows={trend} render={render} name={"trend-" + s} />
        </ChartCard>
      )}
      {path === "/standings" && board}
      {path === "/leaderboard/players" && leaders}
      {path === "/matches" && fixtures("Đã hoàn tất", [...done].reverse())}
      {path === "/schedule" && fixtures("Trận chưa có kết quả", upcoming)}
      {path.startsWith("/players/") && (
        <>
          {leaders}
          {fixtures("Trận đã đấu", done)}
        </>
      )}
      {path.startsWith("/teams/") && (
        <>
          {board}
          <DataTable
            rows={data.players
              .filter((p) => p.TeamID === team)
              .map((p) => ({
                Player: p.PlayerID,
                Position: p.Position,
                Status: p.Status,
              }))}
            render={render}
          />
          {leaders}
          {fixtures("Lịch và kết quả", matches)}
        </>
      )}
      {path === "/transfers" && (
        <DataTable
          name={"transfers-" + s}
          rows={data.transfers.map((t) => ({
            Date: t.TransferDate.slice(0, 10),
            Player: t.PlayerNickname,
            From: t.FromTeamName,
            To: t.ToTeamName,
            Season: t.SeasonName,
          }))}
        />
      )}
    </main>
  );
}
