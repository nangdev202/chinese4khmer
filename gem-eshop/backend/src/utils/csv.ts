import type { Response } from 'express'

type Column<T> = { header: string; value: (row: T) => string | number | boolean | null | undefined }

function cell(value: unknown) {
  if (value === null || value === undefined) return ''
  let text = String(value)
  // Neutralise spreadsheet formulas (CSV injection) in user-provided text.
  if (/^[=+\-@\t\r]/.test(text) && typeof value === 'string') text = `'${text}`
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** Sends rows as a UTF-8 CSV download (with BOM so Excel shows Khmer correctly). */
export function sendCsv<T>(res: Response, filename: string, rows: T[], columns: Column<T>[]) {
  const lines = [
    columns.map((column) => cell(column.header)).join(','),
    ...rows.map((row) => columns.map((column) => cell(column.value(row))).join(',')),
  ]
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
  res.send(`﻿${lines.join('\r\n')}\r\n`)
}
