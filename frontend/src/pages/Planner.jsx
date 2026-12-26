import { useEffect, useState } from "react";
import { useLocation, Link } from "react-router-dom";
import api from "../api/axiosClient";
import {
  DataTable,
  ConfirmDialog,
  ErrorState,
  Toast,
  FilterBar,
  LoadingSkeleton,
  ChartCard,
} from "../components/Hub";
export default function Planner() {
  const { pathname } = useLocation();
  const teams = pathname.endsWith("/teams"),
    schedule = pathname.endsWith("/schedule");
  const [list, setList] = useState([]),
    [season, setSeason] = useState(""),
    [data, setData] = useState(null),
    [version, setVersion] = useState(0);
  const [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [plan, setPlan] = useState(null),
    [confirm, setConfirm] = useState(null),
    [busy, setBusy] = useState(false);
  const current = list.find((s) => s.SeasonID === season);
  useEffect(() => {
    let active = true;
    api
      .get("/admin/seasons")
      .then((r) => {
        if (active) {
          setList(r.data.data);
          setSeason((s) => s || r.data.data[0]?.SeasonID || "");
        }
      })
      .catch(() => setError("Không tải được mùa giải"));
    return () => {
      active = false;
    };
  }, [version]);
  useEffect(() => {
    let active = true;
    if (season || teams)
      api
        .get(teams ? "/admin/teams" : "/league/" + season)
        .then((r) => {
          if (active) setData(teams ? r.data.data : r.data);
        })
        .catch(() => setError("Không tải được đội"));
    return () => {
      active = false;
    };
  }, [season, teams, version]);
  async function post(url, body, preview = false) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const r = await api.post(url, body);
      if (preview) setPlan({ ...r.data, body });
      else {
        setPlan(null);
        setVersion((v) => v + 1);
        setMessage("Đã lưu thay đổi.");
      }
    } catch (e) {
      setError(e.response?.data?.message || "Không thể lưu");
    } finally {
      setBusy(false);
    }
  }
  const manage = (action) =>
    setConfirm({
      text: action + " · " + season + "?",
      run: () =>
        post(
          action === "activate"
            ? "/ops/activate"
            : "/league/" + season + "/manage",
          { season, action },
        ),
    });
  const url = "/league/" + season + "/plan";
  const next = data?.matches?.some((m) => m.Stage === "playoff");
  return (
    <main className="hub">
      <h1>
        {teams
          ? "Đội tuyển"
          : schedule
            ? "Lập lịch thi đấu"
            : "Quản lý giải đấu"}
      </h1>
      {error && <ErrorState>{error}</ErrorState>}
      <Toast>{message}</Toast>
      {teams ? (
        <>
          <form
            className="surface"
            onSubmit={(e) => {
              e.preventDefault();
              post("/ops/teams", Object.fromEntries(new FormData(e.target)));
            }}
          >
            <FilterBar>
              <input
                required
                name="teamId"
                aria-label="Mã đội"
                placeholder="Mã đội"
                maxLength={10}
              />
              <input
                name="name"
                required
                aria-label="Tên đội"
                placeholder="Tên đội"
                maxLength={100}
              />
              <button className="primary" disabled={busy}>
                Tạo đội
              </button>
            </FilterBar>
          </form>
          {data && <DataTable rows={data} />}
        </>
      ) : (
        <>
          <FilterBar>
            <select
              aria-label="Mùa giải"
              value={season}
              onChange={(e) => {
                setData(null);
                setSeason(e.target.value);
                setPlan(null);
                setError("");
                setMessage("");
              }}
            >
              {list.map((s) => (
                <option key={s.SeasonID} value={s.SeasonID}>
                  {s.SeasonName} · {s.Status}
                </option>
              ))}
            </select>
            <Link to="/admin/season">+ Tạo mùa</Link>
          </FilterBar>
          {season && !data && !error && <LoadingSkeleton />}
          {data &&
            current &&
            (schedule ? (
              <>
                <form
                  key={season}
                  className="surface"
                  onChange={() => setPlan(null)}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.target);
                    post(
                      url,
                      {
                        teams: f.getAll("teams"),
                        mode: f.get("mode"),
                        start: new Date(f.get("start")).toISOString(),
                        gap: Number(f.get("gap")),
                        capacity: Number(f.get("capacity")),
                      },
                      true,
                    );
                  }}
                >
                  <div className="formgrid">
                    <label>
                      Thể thức
                      <select name="mode">
                        <option value="single">Round Robin</option>
                        <option value="double">Lượt đi / về</option>
                        <option value="playoff">
                          {next ? "Playoff · vòng tiếp" : "Playoff · khởi tạo"}
                        </option>
                      </select>
                    </label>
                    <label>
                      Ngày bắt đầu
                      <input required name="start" type="datetime-local" />
                    </label>
                    <label>
                      Khoảng cách (ngày)
                      <input
                        name="gap"
                        required
                        type="number"
                        min="1"
                        max="365"
                        defaultValue="1"
                      />
                    </label>
                    <label>
                      Trận / ngày
                      <input
                        name="capacity"
                        required
                        type="number"
                        min="1"
                        max="16"
                        defaultValue="4"
                      />
                    </label>
                  </div>
                  <p className="my-4">
                    Playoff ghép đội theo thứ tự hiển thị. Vòng sau tự lấy đội
                    thắng từ vòng trước.
                  </p>
                  <FilterBar>
                    {data.teams.map((t) => (
                      <label key={t.TeamID}>
                        <span>
                          <input
                            name="teams"
                            type="checkbox"
                            value={t.TeamID}
                            defaultChecked
                          />{" "}
                          {t.TeamName}
                        </span>
                      </label>
                    ))}
                  </FilterBar>
                  <button disabled={busy} className="primary">
                    Xem trước lịch
                  </button>
                </form>
                {plan && (
                  <ChartCard title={plan.rows.length + " trận · UTC"}>
                    <DataTable rows={plan.rows} exportable={false} />
                    <button
                      disabled={busy}
                      className="primary"
                      onClick={() =>
                        setConfirm({
                          text: "Công bố " + plan.rows.length + " trận?",
                          run: () =>
                            post(url, { ...plan.body, confirm: plan.hash }),
                        })
                      }
                    >
                      Lưu lịch
                    </button>
                  </ChartCard>
                )}
                <Link to={"/tournaments/" + season}>Xem lịch và bracket →</Link>
              </>
            ) : (
              <ChartCard title={current.SeasonName}>
                <progress
                  value={data.matches.filter((m) => m.WinnerTeamID).length}
                  max={data.matches.length || 1}
                />
                {data.matches.filter((m) => m.WinnerTeamID).length} /{" "}
                {data.matches.length} trận hoàn tất
                {current.Status === "UPCOMING" && (
                  <form
                    key={season}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = Object.fromEntries(new FormData(e.target));
                      post("/league/" + season + "/manage", {
                        ...f,
                        action: "edit",
                        maxTeams: Number(f.maxTeams),
                      });
                    }}
                  >
                    <div className="formgrid">
                      {[
                        ["name", "Tên", current.SeasonName, "text"],
                        [
                          "start",
                          "Bắt đầu",
                          current.StartDate.slice(0, 10),
                          "date",
                        ],
                        [
                          "end",
                          "Kết thúc",
                          current.EndDate.slice(0, 10),
                          "date",
                        ],
                        [
                          "deadline",
                          "Hạn đăng ký",
                          current.RegistrationEnd?.slice(0, 10),
                          "date",
                        ],
                        ["maxTeams", "Số đội", current.MaxTeams, "number"],
                      ].map(([k, t, v, type]) => (
                        <label key={k}>
                          {t}
                          <input
                            name={k}
                            type={type}
                            defaultValue={v}
                            required={k !== "deadline"}
                          />
                        </label>
                      ))}
                      <label>
                        Series
                        <select name="format" defaultValue={current.Format}>
                          {["BO1", "BO3", "BO5"].map((f) => (
                            <option key={f}>{f}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <button disabled={busy}>Lưu thông tin</button>
                  </form>
                )}
                <FilterBar>
                  {!current.ArchivedAt && (
                    <button
                      disabled={busy}
                      className="primary"
                      onClick={() =>
                        manage(
                          {
                            UPCOMING: "activate",
                            ACTIVE: "finish",
                            COMPLETED: "archive",
                          }[current.Status],
                        )
                      }
                    >
                      {
                        {
                          UPCOMING: "Bắt đầu",
                          ACTIVE: "Kết thúc",
                          COMPLETED: "Lưu trữ",
                        }[current.Status]
                      }
                    </button>
                  )}
                  <Link to={"/tournaments/" + season}>Xem giải đấu</Link>
                </FilterBar>
              </ChartCard>
            ))}
        </>
      )}
      <ConfirmDialog
        message={confirm?.text}
        onClose={() => setConfirm(null)}
        onConfirm={confirm?.run}
      />
    </main>
  );
}
