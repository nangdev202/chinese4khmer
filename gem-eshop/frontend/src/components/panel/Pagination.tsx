import { ChevronLeft, ChevronRight } from 'lucide-react'

type PaginationProps = {
  page: number
  pageSize: number
  total: number
  onPage: (page: number) => void
}

export function Pagination({ page, pageSize, total, onPage }: PaginationProps) {
  if (total <= pageSize && page === 1) return null
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const from = total ? (page - 1) * pageSize + 1 : 0
  const to = Math.min(total, page * pageSize)
  return (
    <nav aria-label="Pagination" className="panel-pagination">
      <span>{from}–{to} of {total}</span>
      <div>
        <button aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)} type="button">
          <ChevronLeft size={16} />
        </button>
        <b>{page} / {pages}</b>
        <button aria-label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)} type="button">
          <ChevronRight size={16} />
        </button>
      </div>
    </nav>
  )
}
