import type { Sale } from "@grocery/shared";
import { forwardRef } from "react";
import { useStoreSettings } from "../../app/SettingsProvider";
import { formatDateTime, formatKhr, formatMoney, formatQuantity, formatUsd, humanize } from "../../lib/format";

/** Printable receipt. Rendered on screen in a modal and printed via printElement(). */
export const Receipt = forwardRef<HTMLDivElement, { sale: Sale }>(function Receipt({ sale }, ref) {
  const store = useStoreSettings();
  const usd = sale.usdRate ?? store.usdRate;
  return (
    <div className="receipt" ref={ref}>
      <div className="receipt-header">
        <strong className="receipt-store">{store.storeName}</strong>
        {store.address && <div>{store.address}</div>}
        {(store.phone || store.email) && <div>{[store.phone, store.email].filter(Boolean).join(" · ")}</div>}
      </div>
      <div className="receipt-meta">
        <div>
          <span>Receipt</span>
          <span>{sale.saleNo}</span>
        </div>
        <div>
          <span>Date</span>
          <span>{formatDateTime(sale.soldAt)}</span>
        </div>
        <div>
          <span>Cashier</span>
          <span>{sale.cashier}</span>
        </div>
        {sale.customer && (
          <div>
            <span>Customer</span>
            <span>{sale.customer.name}</span>
          </div>
        )}
      </div>
      <table className="receipt-items">
        <tbody>
          {sale.items?.map((item) => (
            <tr key={item.id}>
              <td>
                <div>{item.name}</div>
                <small>
                  {formatQuantity(item.quantity, item.unitSymbol)} × {formatKhr(item.unitPrice)}
                  {item.discount > 0 && ` · −${formatKhr(item.discount)}`}
                  {item.quantityReturned > 0 && ` · returned ${formatQuantity(item.quantityReturned)}`}
                </small>
              </td>
              <td className="align-right">{formatKhr(item.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="receipt-totals">
        <div>
          <span>Subtotal</span>
          <span>{formatKhr(sale.subtotal)}</span>
        </div>
        {sale.discount > 0 && (
          <div>
            <span>Discount</span>
            <span>−{formatKhr(sale.discount)}</span>
          </div>
        )}
        {sale.tax > 0 && (
          <div>
            <span>Tax</span>
            <span>{formatKhr(sale.tax)}</span>
          </div>
        )}
        <div className="receipt-grand">
          <span>Total</span>
          <span>{formatKhr(sale.total)}</span>
        </div>
        {store.showUsdOnReceipt && usd > 0 && (
          <div>
            <span>Total (USD @ {formatKhr(usd)})</span>
            <span>{formatUsd(sale.total / usd)}</span>
          </div>
        )}
        {sale.payments?.map((p) => (
          <div key={p.id}>
            <span>Paid ({p.method})</span>
            <span>{formatMoney(p.amount, p.currencyCode)}</span>
          </div>
        ))}
        {sale.changeKhr > 0 && (
          <div>
            <span>Change</span>
            <span>{formatKhr(sale.changeKhr)}</span>
          </div>
        )}
        {sale.refundedKhr > 0 && (
          <div>
            <span>Refunded</span>
            <span>−{formatKhr(sale.refundedKhr)}</span>
          </div>
        )}
        {sale.balanceKhr > 0 && (
          <div className="receipt-grand">
            <span>Balance owed</span>
            <span>{formatKhr(sale.balanceKhr)}</span>
          </div>
        )}
      </div>
      {sale.status !== "COMPLETED" && (
        <div className="receipt-refunded">
          {humanize(sale.status).toUpperCase()}
          {sale.voidReason ? ` — ${sale.voidReason}` : ""}
        </div>
      )}
      {store.receiptFooter && <div className="receipt-footer">{store.receiptFooter}</div>}
    </div>
  );
});

/** Prints a single element in an isolated iframe so the rest of the app is not printed. */
export function printElement(element: HTMLElement | null) {
  if (!element) return;
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open();
  doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>Receipt</title><style>
    @page { margin: 6mm; }
    body { margin: 0; font: 12px/1.45 ui-monospace, Menlo, Consolas, monospace; color: #000; }
    .receipt { width: 72mm; margin: 0 auto; }
    .receipt-header { text-align: center; margin-bottom: 8px; }
    .receipt-store { font-size: 15px; display: block; }
    .receipt-meta div, .receipt-totals div { display: flex; justify-content: space-between; gap: 8px; }
    .receipt-meta { border-top: 1px dashed #000; border-bottom: 1px dashed #000; padding: 6px 0; margin-bottom: 6px; }
    table { width: 100%; border-collapse: collapse; } td { padding: 3px 0; vertical-align: top; } small { color: #333; }
    .align-right { text-align: right; white-space: nowrap; }
    .receipt-totals { border-top: 1px dashed #000; padding-top: 6px; }
    .receipt-grand { font-weight: 700; font-size: 14px; margin: 3px 0; }
    .receipt-refunded { text-align: center; font-weight: 700; margin-top: 8px; }
    .receipt-footer { text-align: center; margin-top: 10px; border-top: 1px dashed #000; padding-top: 6px; }
  </style></head><body>${element.outerHTML}</body></html>`);
  doc.close();
  frame.contentWindow!.focus();
  frame.contentWindow!.print();
  setTimeout(() => frame.remove(), 1000);
}
