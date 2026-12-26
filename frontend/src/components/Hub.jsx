import { useState, useRef, useEffect } from "react";
import { Search, Download, AlertCircle } from "lucide-react";
export function StatCard({ title, value }) {
  return (
    <div className="metric">
      <small>{title}</small>
      <strong>{value ?? "N/A"}</strong>
    </div>
  );
}
export function StatusBadge({ children }) {
  return <span className={"badge " + children}>{children}</span>;
}
export function ChartCard({ title, children }) {
  return (
    <section className="surface">
      <h2>{title}</h2>
      {children}
    </section>
  );
}
export function FilterBar({ children }) {
  return <div className="filters">{children}</div>;
}
export function LoadingSkeleton() {
  return (
    <div role="status" className="surface animate-pulse">
      Đang tải dữ liệu…
    </div>
  );
}
export function ErrorState({ children }) {
  return (
    <p className="notice error" role="alert">
      <AlertCircle size={18} />
      {children}
    </p>
  );
}
export function EmptyState() {
  return <p className="notice">Chưa có dữ liệu phù hợp.</p>;
}
export function Toast({ children }) {
  return (
    children && (
      <p className="notice" role="status">
        {children}
      </p>
    )
  );
}
function Modal({ children, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} onCancel={onClose}>
      {children}
    </dialog>
  );
}
export function ConfirmDialog({ message, onClose, onConfirm }) {
  return message ? (
    <Modal onClose={onClose}>
      <h2>Xác nhận thao tác</h2>
      <p>{message}</p>
      <FilterBar>
        <button onClick={onClose}>Quay lại</button>
        <button
          className="primary"
          onClick={() => {
            onClose();
            onConfirm();
          }}
        >
          Xác nhận
        </button>
      </FilterBar>
    </Modal>
  ) : null;
}
function SearchInput({ value, onChange }) {
  return (
    <label className="search">
      <Search size={16} />
      <input
        aria-label="Tìm kiếm"
        placeholder="Tìm kiếm…"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
function Pagination({ page, setPage, total }) {
  return (
    total > 1 && (
      <FilterBar>
        <button disabled={!page} onClick={() => setPage(page - 1)}>
          Trước
        </button>
        {page + 1} / {total}
        <button disabled={page + 1 >= total} onClick={() => setPage(page + 1)}>
          Sau
        </button>
      </FilterBar>
    )
  );
}
const safe = (x) =>
  typeof x === "string" && /^[\s]*[=+@-]/.test(x) ? "'" + x : x;
async function download(rows, keys, name, excel) {
  const data = [
    keys,
    ...rows.map((row) => keys.map((k) => safe(row[k] ?? ""))),
  ];
  if (excel) {
    const x = await import("xlsx");
    const book = x.utils.book_new();
    x.utils.book_append_sheet(book, x.utils.aoa_to_sheet(data), "Report");
    x.writeFile(book, name + ".xlsx");
    return;
  }
  const csv = data
    .map((r) =>
      r.map((x) => '"' + String(x).replaceAll('"', '""') + '"').join(","),
    )
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
  );
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function DataTable({
  rows,
  name = "report",
  render = {},
  exportable = true,
}) {
  const [term, setTerm] = useState(""),
    [page, setPage] = useState(0);
  const keys = Object.keys(rows[0] || {});
  const filtered = rows.filter((r) =>
    keys.some((k) =>
      String(r[k] ?? "")
        .toLowerCase()
        .includes(term.toLowerCase()),
    ),
  );
  const total = Math.ceil(filtered.length / 10),
    p = Math.min(page, Math.max(total - 1, 0));
  return (
    <div className="sheet">
      <FilterBar>
        <SearchInput
          value={term}
          onChange={(v) => {
            setTerm(v);
            setPage(0);
          }}
        />
        <small>{filtered.length} dòng</small>
        {exportable && filtered.length > 0 && (
          <>
            <button onClick={() => download(filtered, keys, name, false)}>
              <Download size={14} />
              CSV
            </button>
            <button onClick={() => download(filtered, keys, name, true)}>
              Excel
            </button>
          </>
        )}
      </FilterBar>
      {!filtered.length ? (
        <EmptyState />
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {keys.map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.slice(p * 10, p * 10 + 10).map((r, i) => (
                <tr key={i}>
                  {keys.map((k) => (
                    <td key={k}>
                      {render[k] ? render[k](r[k], r) : (r[k] ?? "N/A")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination total={total} page={p} setPage={setPage} />
    </div>
  );
}
