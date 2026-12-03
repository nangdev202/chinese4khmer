import type { PaginationMeta } from "@grocery/shared";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

export type Column<T> = {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  align?: "left" | "right" | "center";
  className?: string;
  /** Hide on narrow screens. */
  hideOnMobile?: boolean;
};

type DataTableProps<T> = {
  columns: Column<T>[];
  rows: T[] | undefined;
  rowKey: (row: T) => string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  empty?: ReactNode;
  onRowClick?: (row: T) => void;
  footer?: ReactNode;
};

export function DataTable<T>({ columns, rows, rowKey, loading, error, onRetry, empty = "Nothing here yet.", onRowClick, footer }: DataTableProps<T>) {
  const cellClass = (column: Column<T>) => [column.align ? `align-${column.align}` : "", column.hideOnMobile ? "hide-mobile" : "", column.className ?? ""].join(" ").trim();

  return (
    <>
      {error && (
        <div className="alert alert-error" role="alert">
          <span>{error}</span>
          {onRetry && (
            <button type="button" onClick={onRetry}>
              Try again
            </button>
          )}
        </div>
      )}
      <div className="table-scroll">
        <table className={onRowClick ? "table-clickable" : undefined}>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column.key} className={cellClass(column)}>
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && !rows?.length &&
              Array.from({ length: 5 }, (_, i) => (
                <tr key={`skeleton-${i}`} className="skeleton-row">
                  {columns.map((column) => (
                    <td key={column.key} className={cellClass(column)}>
                      <span className="skeleton" />
                    </td>
                  ))}
                </tr>
              ))}
            {!loading && !error && rows?.length === 0 && (
              <tr>
                <td colSpan={columns.length} className="empty-cell">
                  {empty}
                </td>
              </tr>
            )}
            {rows?.map((row) => (
              <tr
                key={rowKey(row)}
                className={loading ? "row-loading" : undefined}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={onRowClick ? (e) => e.key === "Enter" && onRowClick(row) : undefined}
                tabIndex={onRowClick ? 0 : undefined}
              >
                {columns.map((column) => (
                  <td key={column.key} className={cellClass(column)}>
                    {column.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {footer && <tfoot>{footer}</tfoot>}
        </table>
      </div>
    </>
  );
}

export function Pagination({ meta, onPage }: { meta?: PaginationMeta; onPage: (page: number) => void }) {
  if (!meta || meta.total === 0) return null;
  const from = (meta.page - 1) * meta.pageSize + 1;
  const to = Math.min(meta.total, meta.page * meta.pageSize);
  return (
    <div className="pagination">
      <span>
        {from}–{to} of {meta.total}
      </span>
      <div className="pagination-buttons">
        <button type="button" className="icon-button bordered" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)} aria-label="Previous page">
          <ChevronLeft size={16} />
        </button>
        <span>
          {meta.page} / {meta.totalPages}
        </span>
        <button type="button" className="icon-button bordered" disabled={meta.page >= meta.totalPages} onClick={() => onPage(meta.page + 1)} aria-label="Next page">
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}
