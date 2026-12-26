import { NavLink, Link, useLocation } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { Trophy, ChevronRight } from "lucide-react";
const menus = {
  public: [
    ["/", "Trang chủ"],
    ["/tournaments", "Giải đấu"],
    ["/schedule", "Lịch thi đấu"],
    ["/matches", "Kết quả"],
    ["/standings", "Bảng xếp hạng"],
    ["/leaderboard/players", "Tuyển thủ"],
    ["/transfers", "Chuyển nhượng"],
  ],
  admin: [
    ["/admin", "Tổng quan"],
    ["/admin/tournaments", "Quản lý giải"],
    ["/admin/season", "Tạo mùa"],
    ["/admin/teams", "Đội tuyển"],
    ["/admin/season-teams", "Đăng ký đội"],
    ["/admin/players", "Tuyển thủ"],
    ["/admin/roster", "Đăng ký đội hình"],
    ["/admin/roster-view", "Đội hình"],
    ["/admin/transfer", "Chuyển nhượng"],
    ["/admin/schedule", "Sinh lịch"],
    ["/admin/match", "Trung tâm trận đấu"],
    ["/admin/users", "Tài khoản"],
    ["/admin/data-management", "Quản trị dữ liệu"],
    ["/admin/audit", "Nhật ký"],
  ],
  analyst: [
    ["/analyst", "Tổng quan"],
    ["/analyst/form", "Phong độ"],
    ["/analyst/compare", "So sánh tuyển thủ"],
    ["/analyst/teams", "So sánh đội"],
    ["/analyst/h2h", "Đối đầu"],
    ["/analyst/meta", "Meta"],
    ["/analyst/report", "Báo cáo mùa"],
    ["/analyst/predict", "Dự đoán"],
  ],
};
function Header() {
  const { user, isAdmin, isAnalyst, logout } = useAuth();
  return (
    <header className="hubhead">
      <Link to="/" className="brand">
        <Trophy size={21} /> LEAGUE <b>HUB</b>
      </Link>
      <nav>
        <Link to="/">Portal</Link>
        {isAdmin && <Link to="/admin">Admin</Link>}
        {isAnalyst && <Link to="/analyst">Analyst</Link>}
        {user ? (
          <button onClick={logout}>Đăng xuất</button>
        ) : (
          <Link to="/login">Đăng nhập</Link>
        )}
      </nav>
    </header>
  );
}
function Breadcrumb({ mode, path }) {
  return (
    <div className="crumb">
      {mode}
      <ChevronRight size={13} />
      {menus[mode].find(([p]) => path === p)?.[1] || "Chi tiết"}
    </div>
  );
}
function Sidebar({ mode }) {
  return (
    <aside className="hubside">
      {menus[mode].map(([p, title]) => (
        <NavLink end key={p} to={p}>
          {title}
        </NavLink>
      ))}
    </aside>
  );
}
function AppLayout({ mode, children }) {
  const { pathname } = useLocation();
  return (
    <div className="shell">
      <Header />
      <div className="workspace">
        <Sidebar mode={mode} />
        <div className="hubcontent">
          <Breadcrumb mode={mode} path={pathname} />
          {children}
        </div>
      </div>
    </div>
  );
}
function PublicLayout({ children }) {
  return <AppLayout mode="public">{children}</AppLayout>;
}
function AdminLayout({ children }) {
  return <AppLayout mode="admin">{children}</AppLayout>;
}
function AnalystLayout({ children }) {
  return <AppLayout mode="analyst">{children}</AppLayout>;
}
export default function Layout({ children }) {
  const { pathname } = useLocation();
  const Wrap = pathname.startsWith("/admin")
    ? AdminLayout
    : pathname.startsWith("/analyst")
      ? AnalystLayout
      : PublicLayout;
  return <Wrap>{children}</Wrap>;
}
