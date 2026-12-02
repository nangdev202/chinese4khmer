import { Download } from 'lucide-react'
import { adminApi } from '../../api'
import type { Query } from '../../api/admin'

/** Downloads the current list (same filters, up to 10,000 rows) as CSV. */
export function ExportButton({ kind, query }: { kind: 'orders' | 'payments' | 'customers'; query: Query }) {
  const { page: _page, pageSize: _pageSize, ...filters } = query
  return (
    <a className="panel-button" download href={adminApi.exportUrl(kind, filters)}>
      <Download size={14} aria-hidden="true" /> Export CSV
    </a>
  )
}
