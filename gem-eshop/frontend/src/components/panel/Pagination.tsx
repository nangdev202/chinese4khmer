import { ChevronLeft, ChevronRight } from 'lucide-react'

type PaginationProps = {
  page: number
  pageSize: number
  total: number
  onPage: (page: number) => void
  /** Shows a rows-per-page menu when given. */
  onPageSize?: (pageSize: number) => void
  pageSizes?: number[]
}

/** 1 … 4 5 [6] 7 8 … 20 */
function pageList(page: number, pages: number): (number | 'gap')[] {
  const wanted = new Set([1, pages, page - 1, page, page + 1])
  if (page <= 3) [2, 3, 4].forEach((value) => wanted.add(value))
  if (page >= pages - 2) [pages - 1, pages - 2, pages - 3].forEach((value) => wanted.add(value))
  const sorted = [...wanted].filter((value) => value >= 1 && value <= pages).sort((a, b) => a - b)
  const result: (number | 'gap')[] = []
  sorted.forEach((value, index) => {
    if (index && value - sorted[index - 1] > 1) result.push('gap')
    result.push(value)
  })
  return result
}

export function Pagination({ page, pageSize, total, onPage, onPageSize, pageSizes = [10, 25, 50, 100] }: PaginationProps) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  if (total <= pageSize && page === 1 && !onPageSize) return null
  if (!total) return null
  const from = (page - 1) * pageSize + 1
  const to = Math.min(total, page * pageSize)
  return (
    <nav aria-label="Pagination" className="panel-pagination">
      <span className="panel-pagination-summary">
        Showing <b>{from.toLocaleString('en-US')}–{to.toLocaleString('en-US')}</b> of <b>{total.toLocaleString('en-US')}</b>
      </span>
      {onPageSize && (
        <label className="panel-pagination-size">
          <span>Rows</span>
          <select onChange={(event) => onPageSize(Number(event.target.value))} value={pageSize}>
            {[...new Set([...pageSizes, pageSize])].sort((a, b) => a - b).map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
        </label>
      )}
      {pages > 1 && (
        <div className="panel-pagination-pages">
          <button aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)} type="button">
            <ChevronLeft size={16} />
          </button>
          {pageList(page, pages).map((item, index) => item === 'gap'
            ? <span aria-hidden="true" className="panel-pagination-gap" key={`gap-${index}`}>…</span>
            : (
              <button aria-current={item === page ? 'page' : undefined} aria-label={`Page ${item}`} className={item === page ? 'is-current' : undefined} key={item} onClick={() => onPage(item)} type="button">
                {item}
              </button>
            ))}
          <button aria-label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)} type="button">
            <ChevronRight size={16} />
          </button>
        </div>
      )}
    </nav>
  )
}
