import { PERMISSIONS, type CashShift, type CashShiftDetail } from "@grocery/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowDownCircle, ArrowUpCircle, Clock, Download, Lock, PlayCircle, Scale, Wallet } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../../app/AuthProvider";
import { DateRangeFilter, EmptyState, PageHeader, StatCard, Toolbar } from "../../components/ui/Common";
import { DataTable, Pagination, type Column } from "../../components/ui/DataTable";
import { shiftsApi, usersApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { downloadCsv } from "../../lib/csv";
import { daysAgo, formatDateTime, formatKhr, formatTime, formatUsd, isoDay } from "../../lib/format";
import { CloseShiftModal, OpenShiftModal, ShiftCashModal, ShiftDetailModal, ShiftStatusBadge, ShiftSummary } from "./ShiftDialogs";

const duration = (from: string, to: string | null) => {
  const minutes = Math.max(0, Math.round(((to ? new Date(to) : new Date()).getTime() - new Date(from).getTime()) / 60_000));
  return minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`;
};

/** The signed-in user's open shift, with pay-in/out and close actions; or a prompt to open one. */
function MyShiftPanel({ onOpen, onCash, onClose }: { onOpen: () => void; onCash: (direction: "IN" | "OUT") => void; onClose: (shift: CashShiftDetail) => void }) {
  const current = useQuery({ queryKey: ["shifts", "current"], queryFn: shiftsApi.current, refetchInterval: 60_000 });
  const shift = current.data;
  if (current.isPending) return null;
  if (!shift) {
    return (
      <section className="panel">
        <EmptyState
          icon={Clock}
          title="You don't have an open shift"
          description="Open a shift with the float in your drawer. Cash you take is tracked against it, and you count the drawer when you close."
          action={
            <button type="button" className="button button-primary" onClick={onOpen}>
              <PlayCircle size={16} /> Open shift
            </button>
          }
        />
      </section>
    );
  }
  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <h2>
            My shift · {shift.shiftNo}
          </h2>
          <p>
            Opened {formatTime(shift.openedAt)} · {duration(shift.openedAt, null)} ago
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="button button-secondary button-sm" onClick={() => onCash("IN")}>
            <ArrowDownCircle size={14} /> Pay in
          </button>
          <button type="button" className="button button-secondary button-sm" onClick={() => onCash("OUT")}>
            <ArrowUpCircle size={14} /> Pay out
          </button>
          <button type="button" className="button button-primary button-sm" onClick={() => onClose(shift)}>
            <Lock size={14} /> Count and close
          </button>
        </div>
      </div>
      <ShiftSummary shift={shift} />
    </section>
  );
}

export function ShiftsPage() {
  const { can, user } = useAuth();
  const canSell = can(PERMISSIONS.SALES_CREATE);
  const seesAll = can(PERMISSIONS.FINANCE_VIEW, PERMISSIONS.FINANCE_MANAGE);
  const canCloseOthers = can(PERMISSIONS.FINANCE_MANAGE);
  const [range, setRange] = useState({ from: daysAgo(6), to: isoDay() });
  const [status, setStatus] = useState("");
  const [userId, setUserId] = useState("");
  const [page, setPage] = useState(1);
  const [opening, setOpening] = useState(false);
  const [cash, setCash] = useState<"IN" | "OUT" | null>(null);
  const [closing, setClosing] = useState<CashShift | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);

  const params = { ...range, status, userId, page, pageSize: 25 };
  const list = useQuery({ queryKey: ["shifts", "list", params], queryFn: () => shiftsApi.list(params), placeholderData: keepPreviousData });
  const users = useQuery({ queryKey: ["users", "all"], queryFn: () => usersApi.list({ pageSize: 100 }), enabled: seesAll && can(PERMISSIONS.USERS_MANAGE) });
  const rows = list.data?.data ?? [];
  const closed = rows.filter((s) => s.status === "CLOSED");
  const openCount = rows.filter((s) => s.status === "OPEN").length;
  const net = closed.reduce((sum, s) => sum + (s.differenceKhr ?? 0), 0);

  const columns: Column<CashShift>[] = [
    {
      key: "shift",
      header: "SHIFT",
      render: (s) => (
        <div className="cell-stack">
          <strong className="order-id">{s.shiftNo}</strong>
          <small>{s.device ?? "—"}</small>
        </div>
      ),
    },
    ...(seesAll ? [{ key: "cashier", header: "CASHIER", render: (s: CashShift) => s.cashier.name }] : []),
    {
      key: "time",
      header: "OPENED",
      render: (s) => (
        <div className="cell-stack">
          <span>{formatDateTime(s.openedAt)}</span>
          <small>{s.closedAt ? `closed after ${duration(s.openedAt, s.closedAt)}` : `open ${duration(s.openedAt, null)}`}</small>
        </div>
      ),
    },
    {
      key: "sales",
      header: "SALES",
      align: "right",
      render: (s) => (
        <div className="cell-stack">
          <strong>{formatKhr(s.salesKhr)}</strong>
          <small>{s.saleCount} sales</small>
        </div>
      ),
    },
    { key: "expected", header: "EXPECTED", align: "right", hideOnMobile: true, render: (s) => <span>{formatKhr(s.expected.khr)}{s.expected.usd ? <small className="muted"> + {formatUsd(s.expected.usd)}</small> : null}</span> },
    { key: "counted", header: "COUNTED", align: "right", hideOnMobile: true, render: (s) => (s.counted ? <span>{formatKhr(s.counted.khr)}{s.counted.usd ? <small className="muted"> + {formatUsd(s.counted.usd)}</small> : null}</span> : <span className="muted">—</span>) },
    { key: "status", header: "RESULT", render: (s) => <ShiftStatusBadge shift={s} /> },
    {
      key: "actions",
      header: "",
      align: "right",
      render: (s) =>
        s.status === "OPEN" && (s.cashier.id === user?.id || canCloseOthers) ? (
          <button type="button" className="button button-secondary button-sm" onClick={(e) => (e.stopPropagation(), setClosing(s))}>
            Close
          </button>
        ) : null,
    },
  ];

  function exportCsv() {
    downloadCsv(
      `shifts-${range.from}-to-${range.to}.csv`,
      ["Shift", "Cashier", "Opened", "Closed", "Sales", "Sales KHR", "Expected KHR", "Expected USD", "Counted KHR", "Counted USD", "Difference KHR"],
      rows.map((s) => [s.shiftNo, s.cashier.name, s.openedAt, s.closedAt ?? "", s.saleCount, s.salesKhr, s.expected.khr, s.expected.usd, s.counted?.khr ?? "", s.counted?.usd ?? "", s.differenceKhr ?? ""]),
    );
  }

  return (
    <>
      <PageHeader eyebrow="WORKSPACE" title="Till shifts" description="Open the drawer with a float, track cash in and out, and count it at close" />
      {canSell && (
        <MyShiftPanel onOpen={() => setOpening(true)} onCash={setCash} onClose={setClosing} />
      )}
      <section className="metric-grid metric-grid-4 section-gap">
        <StatCard label="Shifts" value={list.data?.meta.total ?? "—"} icon={Clock} note="in this period" />
        <StatCard label="Open now" value={openCount} icon={PlayCircle} tone="blue" note="on this page" />
        <StatCard label="Sales in shifts" value={formatKhr(rows.reduce((sum, s) => sum + s.salesKhr, 0))} icon={Wallet} tone="purple" note="on this page" />
        <StatCard label="Over / short" value={formatKhr(net)} icon={Scale} tone={net < 0 ? "red" : net > 0 ? "amber" : "green"} note={`${closed.filter((s) => s.differenceKhr).length} of ${closed.length} closed shifts off`} />
      </section>
      <section className="panel list-panel section-gap">
        <Toolbar>
          <DateRangeFilter {...range} onChange={(r) => (setRange(r), setPage(1))} />
          <select className="select-input" value={status} onChange={(e) => (setStatus(e.target.value), setPage(1))} aria-label="Status">
            <option value="">All shifts</option>
            <option value="OPEN">Open</option>
            <option value="CLOSED">Closed</option>
          </select>
          {seesAll && users.data && (
            <select className="select-input" value={userId} onChange={(e) => (setUserId(e.target.value), setPage(1))} aria-label="Cashier">
              <option value="">All cashiers</option>
              {users.data.data.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName}
                </option>
              ))}
            </select>
          )}
          <button type="button" className="button button-secondary" onClick={exportCsv} disabled={!rows.length}>
            <Download size={15} /> Export
          </button>
        </Toolbar>
        <DataTable
          columns={columns}
          rows={list.data?.data}
          rowKey={(s) => s.id}
          loading={list.isFetching}
          error={list.error ? errorMessage(list.error) : null}
          onRetry={() => void list.refetch()}
          onRowClick={(s) => setViewing(s.id)}
          empty="No shifts in this period."
        />
        <Pagination meta={list.data?.meta} onPage={setPage} />
      </section>
      <OpenShiftModal open={opening} onClose={() => setOpening(false)} />
      <ShiftCashModal direction={cash} onClose={() => setCash(null)} />
      <CloseShiftModal shift={closing} onClose={() => setClosing(null)} />
      <ShiftDetailModal shiftId={viewing} onClose={() => setViewing(null)} onCloseShift={(s) => (s.cashier.id === user?.id || canCloseOthers ? (setViewing(null), setClosing(s)) : undefined)} />
    </>
  );
}
