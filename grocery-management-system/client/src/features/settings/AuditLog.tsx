import type { AuditLogEntry } from "@grocery/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Badge, SearchInput, Toolbar } from "../../components/ui/Common";
import { DataTable, Pagination, type Column } from "../../components/ui/DataTable";
import { Modal } from "../../components/ui/Modal";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { auditApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { formatDateTime, humanize } from "../../lib/format";

export function AuditLog() {
  const [entityType, setEntityType] = useState("");
  const [action, setAction] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<AuditLogEntry | null>(null);
  const debouncedEntity = useDebouncedValue(entityType);
  const debouncedAction = useDebouncedValue(action);
  const params = { entityType: debouncedEntity, action: debouncedAction, page, pageSize: 30 };
  const list = useQuery({ queryKey: ["audit", params], queryFn: () => auditApi.list(params), placeholderData: keepPreviousData });

  const columns: Column<AuditLogEntry>[] = [
    { key: "when", header: "WHEN", render: (e) => formatDateTime(e.createdAt) },
    { key: "user", header: "USER", render: (e) => e.user ?? <span className="muted">system</span> },
    { key: "action", header: "ACTION", render: (e) => <Badge dot={false}>{humanize(e.action)}</Badge> },
    { key: "entity", header: "RECORD", render: (e) => `${humanize(e.entityType)}${e.entityId ? ` #${e.entityId}` : ""}` },
    { key: "ip", header: "IP", render: (e) => e.ipAddress ?? "—", hideOnMobile: true },
  ];

  return (
    <section className="panel list-panel">
      <div className="panel-header">
        <div>
          <h2>Audit log</h2>
          <p>Sign-ins, voids, price and credit changes, and other sensitive actions</p>
        </div>
      </div>
      <Toolbar>
        <SearchInput value={action} onChange={(v) => (setAction(v), setPage(1))} placeholder="Action, e.g. VOID" />
        <SearchInput value={entityType} onChange={(v) => (setEntityType(v), setPage(1))} placeholder="Record type, e.g. sale" />
      </Toolbar>
      <DataTable columns={columns} rows={list.data?.data} rowKey={(e) => e.id} loading={list.isFetching} error={list.error ? errorMessage(list.error) : null} onRowClick={setSelected} empty="Nothing logged yet." />
      <Pagination meta={list.data?.meta} onPage={setPage} />
      <Modal open={!!selected} onClose={() => setSelected(null)} title={selected ? `${humanize(selected.action)} · ${humanize(selected.entityType)}` : ""} description={selected ? `${formatDateTime(selected.createdAt)} · ${selected.user ?? "system"}` : undefined} size="md">
        {selected && (
          <div className="form-stack">
            {selected.oldValues != null && (
              <>
                <h3 className="section-title">Before</h3>
                <pre className="json-block">{JSON.stringify(selected.oldValues, null, 2)}</pre>
              </>
            )}
            {selected.newValues != null && (
              <>
                <h3 className="section-title">After</h3>
                <pre className="json-block">{JSON.stringify(selected.newValues, null, 2)}</pre>
              </>
            )}
          </div>
        )}
      </Modal>
    </section>
  );
}
