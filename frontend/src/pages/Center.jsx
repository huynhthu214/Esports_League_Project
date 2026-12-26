import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import api from "../api/axiosClient";
import {
  StatCard,
  DataTable,
  ConfirmDialog,
  ErrorState,
  Toast,
  StatusBadge,
  FilterBar,
  LoadingSkeleton,
  ChartCard,
} from "../components/Hub";
const tabs = [
  "Overview",
  "SQL Server",
  "MongoDB",
  "Synchronization Jobs",
  "Data Integrity",
  "Audit Logs",
];
export default function Center() {
  const { pathname } = useLocation();
  const users = pathname.endsWith("/users");
  const [tab, setTab] = useState(
    users ? 6 : pathname.endsWith("/audit") ? 5 : 0,
  );
  const [state, setState] = useState(null),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const [season, setSeason] = useState(""),
    [report, setReport] = useState(null),
    [confirm, setConfirm] = useState(null),
    [version, setVersion] = useState(0),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.all([
      api.get("/ops/overview"),
      api.get("/admin/seasons"),
      api.get("/ops/" + (users ? "users" : tab === 5 ? "audit" : "jobs")),
    ])
      .then(([a, b, c]) => {
        if (active) {
          setState({
            overview: a.data,
            seasons: b.data.data,
            rows: c.data,
            tab,
          });
          setSeason((x) => x || b.data.data[0]?.SeasonID || "");
        }
      })
      .catch(() => {
        if (active) setError("Không thể tải dữ liệu quản trị.");
      });
    return () => {
      active = false;
    };
  }, [tab, version, users]);
  function refresh() {
    setState(null);
    setError("");
    setReport(null);
    setVersion((v) => v + 1);
  }
  async function run(action) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
    } catch (e) {
      setError(
        e.response?.data?.message ||
          "Không thể thực hiện thao tác. Kiểm tra kết nối.",
      );
    } finally {
      setBusy(false);
    }
  }
  function ask(text, path, body) {
    setConfirm({
      text,
      action: () =>
        run(async () => {
          await api.post(path, body);
          refresh();
          setMessage("Đã cập nhật. Hãy đối soát lại sau khi đồng bộ.");
        }),
    });
  }
  const o = state?.overview;
  const issues = report
    ? [
        ...report.issues,
        ...report.standings.map((r) => ({
          match: r.TeamID,
          type: "standings",
        })),
        ...(report.stale || []).map((match) => ({
          match,
          type: "stale player stats",
        })),
      ]
    : [];
  return (
    <main className="hub">
      <div className="line">
        <h1>{users ? "Tài khoản" : "Data Management Center"}</h1>
        <button onClick={refresh}>Làm mới</button>
      </div>
      {!users && (
        <FilterBar>
          {tabs.map((t, i) => (
            <button
              disabled={busy}
              key={t}
              className={i === tab ? "primary" : ""}
              onClick={() => {
                setTab(i);
                setError("");
                setMessage("");
              }}
            >
              {t}
            </button>
          ))}
        </FilterBar>
      )}
      {error && <ErrorState>{error}</ErrorState>}
      <Toast>{message}</Toast>
      {(!state || state.tab !== tab) && !error && <LoadingSkeleton />}
      {state?.tab === tab && (
        <>
          {tab < 3 && (
            <>
              <div className="metrics">
                {tab !== 2 && (
                  <>
                    <StatCard title="SQL Server" value="Online" />
                    <StatCard title="Bảng SQL" value={o.Tables} />
                    <StatCard title="Trận SQL" value={o.Matches} />
                    <StatCard title="SQL · ms" value={o.sqlMs} />
                  </>
                )}
                {tab !== 1 && (
                  <>
                    <StatCard
                      title="MongoDB"
                      value={o.mongo ? "Online" : "Offline"}
                    />
                    <StatCard
                      title="Collection theo dõi"
                      value={o.mongo?.collections}
                    />
                    <StatCard
                      title="Match documents"
                      value={o.mongo?.documents}
                    />
                    <StatCard title="Mongo · ms" value={o.mongo?.ms} />
                  </>
                )}
              </div>
              {tab === 0 && (
                <>
                  <ChartCard title="Transactional Outbox">
                    <div className="metrics">
                      {["pending", "processing", "failed", "completed"].map(
                        (k) => (
                          <StatCard
                            key={k}
                            title={k}
                            value={o.counts[k] || 0}
                          />
                        ),
                      )}
                    </div>
                    <div className="line">
                      Đồng bộ gần nhất{" "}
                      <b>
                        {o.LastSync
                          ? new Date(o.LastSync).toLocaleString()
                          : "N/A"}
                      </b>
                    </div>
                    <div className="line">
                      Đối soát {season} ·{" "}
                      {report ? issues.length + " sai lệch" : "Chưa kiểm tra"}
                      <button onClick={() => setTab(4)}>Data Integrity</button>
                    </div>
                  </ChartCard>
                </>
              )}
              {tab === 1 && (
                <ChartCard title="Dữ liệu nghiệp vụ">
                  <div className="metrics">
                    {["Seasons", "Teams", "Players"].map((k) => (
                      <StatCard title={k} value={o[k]} key={k} />
                    ))}
                  </div>
                </ChartCard>
              )}
              {tab === 2 && (
                <ChartCard title="match_stats">
                  Mỗi trận có một tài liệu theo match_id. Worker chỉ áp dụng
                  phiên bản mới hơn.
                </ChartCard>
              )}
            </>
          )}
          {tab === 3 && (
            <DataTable
              name="synchronization"
              rows={state.rows.map((j) => ({
                MatchID: j.MatchID,
                State: j.State,
                Revision: j.Revision,
                Retries: Math.max(0, j.Attempts - 1),
                Type: "match.result",
                Created: j.CreatedAt,
                LastAttempt: j.LastAttempt,
                Error: j.ErrorSummary,
                EventId: j.EventId,
              }))}
              render={{
                State: (x, r) =>
                  x === "failed" ? (
                    <button
                      onClick={() =>
                        ask(
                          "Thử lại " + r.MatchID + "?",
                          "/ops/jobs/" + r.EventId + "/retry",
                          {},
                        )
                      }
                    >
                      Retry failed
                    </button>
                  ) : (
                    <StatusBadge>{x}</StatusBadge>
                  ),
              }}
            />
          )}
          {tab === 4 && (
            <ChartCard title="Đối soát theo mùa">
              <FilterBar>
                <select
                  aria-label="Mùa giải"
                  disabled={busy}
                  value={season}
                  onChange={(e) => {
                    setSeason(e.target.value);
                    setReport(null);
                  }}
                >
                  {state.seasons.map((s) => (
                    <option key={s.SeasonID} value={s.SeasonID}>
                      {s.SeasonName}
                    </option>
                  ))}
                </select>
                <button
                  className="primary"
                  disabled={busy || !season}
                  onClick={() =>
                    run(async () => {
                      setReport(null);
                      setReport(
                        (
                          await api.get("/ops/integrity", {
                            params: { season },
                          })
                        ).data,
                      );
                    })
                  }
                >
                  Chạy đối soát
                </button>
                {report && !report.issues.length && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      ask(
                        "Tính lại bảng xếp hạng và toàn bộ thống kê tuyển thủ của " +
                          season +
                          "?",
                        "/ops/rebuild",
                        { season, confirm: season },
                      )
                    }
                  >
                    Rebuild statistics
                  </button>
                )}
              </FilterBar>
              {report && (
                <>
                  <Toast>
                    {issues.length +
                      " sai lệch · " +
                      (report.stale === null
                        ? "Chưa kiểm tra cache do lỗi tài liệu"
                        : "Đã kiểm tra cache")}
                  </Toast>
                  <DataTable
                    name={"integrity-" + season}
                    rows={(issues.length
                      ? issues
                      : [{ match: "—", type: "OK" }]
                    ).map((i) => ({
                      Season: season,
                      Resource: i.match,
                      Finding: i.type,
                    }))}
                  />
                </>
              )}
            </ChartCard>
          )}
          {tab === 5 && <DataTable rows={state.rows} exportable={false} />}
          {tab === 6 && (
            <DataTable
              rows={state.rows}
              exportable={false}
              render={{
                Role: (role, r) => (
                  <select
                    aria-label={"Vai trò " + r.Username}
                    value={role}
                    onChange={(e) =>
                      ask(
                        "Đổi quyền " +
                          r.Username +
                          " thành " +
                          e.target.value +
                          "?",
                        "/ops/role",
                        { user: r.UserID, role: e.target.value },
                      )
                    }
                  >
                    {["ADMIN", "ANALYST", "COACH", "FAN"].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                ),
              }}
            />
          )}
        </>
      )}
      <ConfirmDialog
        message={confirm?.text}
        onClose={() => setConfirm(null)}
        onConfirm={confirm?.action}
      />
    </main>
  );
}
