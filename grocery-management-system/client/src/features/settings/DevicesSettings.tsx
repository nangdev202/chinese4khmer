import { SYNC_STATUSES, type Device, type SyncOperationEntry } from "@grocery/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Pencil, Power, PowerOff } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Badge } from "../../components/ui/Common";
import { useConfirm } from "../../components/ui/Confirm";
import { DataTable, Pagination, type Column } from "../../components/ui/DataTable";
import { FormError, TextField } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useAppMutation } from "../../hooks/useForm";
import { devicesApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { formatDateTime, humanize } from "../../lib/format";
import { deviceUuid } from "../pos/cart";

const SYNC_TONE = { RECEIVED: "gray", APPLIED: "green", CONFLICT: "amber", REJECTED: "red" } as const;

function RenameModal({ device, onClose }: { device: Device | null; onClose: () => void }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const save = useAppMutation((input: { id: string; name: string }) => devicesApi.update(input.id, { name: input.name }), { invalidate: [["devices"]], success: "Till renamed" });
  useEffect(() => {
    if (device) (setName(device.name), setError(null));
  }, [device]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      await save.mutateAsync({ id: device!.id, name });
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Modal open={!!device} onClose={onClose} title="Rename till" description={device?.uuid} size="sm">
      <form className="form-stack" onSubmit={submit}>
        <FormError message={error} />
        <TextField label="Name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} autoFocus placeholder="e.g. Front counter" />
        <div className="form-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button button-primary" disabled={save.isPending}>
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** Tills that have synced with the server, and the offline-sync log (applied with warnings, rejected). */
export function DevicesSettings() {
  const confirm = useConfirm();
  const thisDevice = deviceUuid();
  const [renaming, setRenaming] = useState<Device | null>(null);
  const [deviceId, setDeviceId] = useState("");
  const [status, setStatus] = useState("issues");
  const [page, setPage] = useState(1);

  const devices = useQuery({ queryKey: ["devices"], queryFn: devicesApi.list });
  const params = { deviceId, status: status === "issues" ? "" : status, issues: status === "issues" ? "true" : "", page, pageSize: 20 };
  const log = useQuery({ queryKey: ["devices", "sync", params], queryFn: () => devicesApi.syncOperations(params), placeholderData: keepPreviousData });
  const toggle = useAppMutation((d: Device) => devicesApi.update(d.id, { isActive: !d.isActive }), { invalidate: [["devices"]], success: (d) => (d.isActive ? `${d.name} enabled` : `${d.name} disabled`), toastErrors: true });

  const columns: Column<Device>[] = [
    {
      key: "name",
      header: "TILL",
      render: (d) => (
        <div className="cell-stack">
          <strong>
            {d.name} {d.uuid === thisDevice && <Badge tone="blue">This browser</Badge>}
          </strong>
          <small>{d.uuid}</small>
        </div>
      ),
    },
    { key: "seen", header: "LAST SEEN", render: (d) => (d.lastSeenAt ? formatDateTime(d.lastSeenAt) : <span className="muted">Never</span>) },
    { key: "sales", header: "SALES", align: "right", render: (d) => d.saleCount, hideOnMobile: true },
    { key: "issues", header: "SYNC ISSUES", align: "right", render: (d) => (d.pendingIssues ? <Badge tone="amber">{d.pendingIssues}</Badge> : <span className="muted">—</span>) },
    { key: "status", header: "STATUS", render: (d) => (d.isActive ? <Badge tone="green">Active</Badge> : <Badge tone="red">Disabled</Badge>) },
    {
      key: "actions",
      header: "",
      align: "right",
      render: (d) => (
        <div className="row-actions">
          <button type="button" className="icon-button" aria-label={`Rename ${d.name}`} onClick={() => setRenaming(d)}>
            <Pencil size={15} />
          </button>
          <button
            type="button"
            className={`icon-button${d.isActive ? " danger" : ""}`}
            title={d.isActive ? "Disable (its offline sales will be refused)" : "Enable"}
            aria-label={d.isActive ? `Disable ${d.name}` : `Enable ${d.name}`}
            onClick={async () => {
              if (!d.isActive || (await confirm({ title: `Disable ${d.name}?`, message: "Sales this till recorded offline will be refused when it syncs. Use this for a lost or retired device.", confirmLabel: "Disable", danger: true })))
                toggle.mutate(d);
            }}
          >
            {d.isActive ? <PowerOff size={15} /> : <Power size={15} />}
          </button>
        </div>
      ),
    },
  ];

  const logColumns: Column<SyncOperationEntry>[] = [
    { key: "time", header: "RECEIVED", render: (o) => formatDateTime(o.receivedAt) },
    { key: "device", header: "TILL", render: (o) => o.device, hideOnMobile: true },
    { key: "sale", header: "SALE", render: (o) => (o.saleNo ? <span className="order-id">{o.saleNo}</span> : <span className="muted">—</span>) },
    { key: "status", header: "RESULT", render: (o) => <Badge tone={o.status === "APPLIED" && o.message ? "amber" : SYNC_TONE[o.status]}>{o.status === "APPLIED" && o.message ? "Applied with warning" : humanize(o.status)}</Badge> },
    { key: "message", header: "DETAILS", render: (o) => o.message ?? <span className="muted">—</span> },
  ];

  return (
    <>
      <section className="panel list-panel">
        <div className="panel-header">
          <div>
            <h2>Tills</h2>
            <p>Each browser running the point of sale registers itself the first time it syncs offline sales.</p>
          </div>
        </div>
        <DataTable columns={columns} rows={devices.data} rowKey={(d) => d.id} loading={devices.isFetching} error={devices.error ? errorMessage(devices.error) : null} onRetry={() => void devices.refetch()} empty="No tills have synced yet." />
      </section>
      <section className="panel list-panel section-gap">
        <div className="panel-header">
          <div>
            <h2>Offline sync log</h2>
            <p>Sales that went through despite a stock or credit shortfall, and ones that were refused</p>
          </div>
        </div>
        <div className="toolbar">
          <select className="select-input" value={status} onChange={(e) => (setStatus(e.target.value), setPage(1))} aria-label="Result">
            <option value="issues">Needs review</option>
            <option value="">Everything</option>
            {SYNC_STATUSES.map((s) => (
              <option key={s} value={s}>
                {humanize(s)}
              </option>
            ))}
          </select>
          <select className="select-input" value={deviceId} onChange={(e) => (setDeviceId(e.target.value), setPage(1))} aria-label="Till">
            <option value="">All tills</option>
            {devices.data?.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
        <DataTable columns={logColumns} rows={log.data?.data} rowKey={(o) => o.id} loading={log.isFetching} error={log.error ? errorMessage(log.error) : null} onRetry={() => void log.refetch()} empty={status === "issues" ? "Nothing needs review." : "No offline sales yet."} />
        <Pagination meta={log.data?.meta} onPage={setPage} />
      </section>
      <RenameModal device={renaming} onClose={() => setRenaming(null)} />
    </>
  );
}
