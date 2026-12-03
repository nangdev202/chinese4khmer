import type { Statement } from "@grocery/shared";
import { useQuery } from "@tanstack/react-query";
import { Download, Printer } from "lucide-react";
import { useState } from "react";
import { errorMessage } from "../../lib/api-client";
import { downloadCsv } from "../../lib/csv";
import { daysAgo, formatDate, formatKhr, humanize, isoDay } from "../../lib/format";
import { DateRangeFilter, Spinner } from "../ui/Common";

/**
 * Account statement with a running balance, for a customer (what they owe) or a supplier (what the
 * store owes). `debitLabel`/`creditLabel` name the columns for the party type.
 */
export function StatementView({
  queryKey,
  load,
  debitLabel,
  creditLabel,
  balanceLabel,
}: {
  queryKey: unknown[];
  load: (range: { from: string; to: string }) => Promise<Statement>;
  debitLabel: string;
  creditLabel: string;
  balanceLabel: string;
}) {
  const [range, setRange] = useState({ from: daysAgo(89), to: isoDay() });
  const statement = useQuery({ queryKey: [...queryKey, range], queryFn: () => load(range) });
  const s = statement.data;

  function exportCsv() {
    if (!s) return;
    downloadCsv(
      `statement-${s.party.code}-${range.from}-to-${range.to}.csv`,
      ["Date", "Type", "Reference", "Description", debitLabel, creditLabel, "Balance"],
      [["", "", "", "Opening balance", "", "", s.openingBalance], ...s.entries.map((e) => [e.date.slice(0, 10), humanize(e.type), e.reference, e.description, e.debit || "", e.credit || "", e.balance]), ["", "", "", "Closing balance", s.totals.debit, s.totals.credit, s.closingBalance]],
    );
  }

  return (
    <div className="statement">
      <div className="toolbar">
        <DateRangeFilter {...range} onChange={setRange} />
        <button type="button" className="button button-secondary button-sm" onClick={exportCsv} disabled={!s}>
          <Download size={14} /> CSV
        </button>
        <button type="button" className="button button-secondary button-sm" onClick={() => window.print()} disabled={!s}>
          <Printer size={14} /> Print
        </button>
      </div>
      {statement.isPending && <Spinner />}
      {statement.error && <div className="alert alert-error">{errorMessage(statement.error)}</div>}
      {s && (
        <div className="table-scroll">
          <table className="statement-table">
            <thead>
              <tr>
                <th>DATE</th>
                <th>DETAILS</th>
                <th className="align-right">{debitLabel.toUpperCase()}</th>
                <th className="align-right">{creditLabel.toUpperCase()}</th>
                <th className="align-right">{balanceLabel.toUpperCase()}</th>
              </tr>
            </thead>
            <tbody>
              <tr className="row-total">
                <td>{formatDate(s.from)}</td>
                <td colSpan={3}>
                  <strong>Opening balance</strong>
                </td>
                <td className="align-right">
                  <strong>{formatKhr(s.openingBalance)}</strong>
                </td>
              </tr>
              {s.entries.map((e, index) => (
                <tr key={`${e.reference}-${index}`}>
                  <td>{formatDate(e.date)}</td>
                  <td>
                    <div className="cell-stack">
                      <strong>{e.reference}</strong>
                      <small>
                        {humanize(e.type)}
                        {e.description && e.description !== e.reference ? ` · ${e.description}` : ""}
                      </small>
                    </div>
                  </td>
                  <td className="align-right">{e.debit ? formatKhr(e.debit) : ""}</td>
                  <td className="align-right">{e.credit ? <span className="text-positive">{formatKhr(e.credit)}</span> : ""}</td>
                  <td className="align-right">{formatKhr(e.balance)}</td>
                </tr>
              ))}
              {s.entries.length === 0 && (
                <tr>
                  <td colSpan={5} className="empty-cell">
                    No activity in this period.
                  </td>
                </tr>
              )}
              <tr className="row-total">
                <td>{formatDate(s.to)}</td>
                <td>
                  <strong>Closing balance</strong>
                </td>
                <td className="align-right">{formatKhr(s.totals.debit)}</td>
                <td className="align-right">{formatKhr(s.totals.credit)}</td>
                <td className="align-right">
                  <strong className={s.closingBalance > 0 ? "text-negative" : undefined}>{formatKhr(s.closingBalance)}</strong>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
