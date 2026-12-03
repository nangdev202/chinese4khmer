import type { OnlineFulfilment, OnlineOrder, OnlineOrderStatus, OnlinePaymentPreference } from "@grocery/shared";
import { Check, Minus, Plus } from "lucide-react";
import { Badge } from "../../components/ui/Common";
import { formatDateTime } from "../../lib/format";

export const ORDER_STATUS_LABEL: Record<OnlineOrderStatus, string> = {
  PENDING: "Waiting for the store",
  CONFIRMED: "Being prepared",
  READY: "Ready",
  OUT_FOR_DELIVERY: "Out for delivery",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};
const TONE: Record<OnlineOrderStatus, "amber" | "blue" | "green" | "purple" | "gray" | "red"> = {
  PENDING: "amber",
  CONFIRMED: "blue",
  READY: "green",
  OUT_FOR_DELIVERY: "purple",
  COMPLETED: "gray",
  CANCELLED: "red",
};
export const FULFILMENT_LABEL: Record<OnlineFulfilment, string> = { PICKUP: "Pickup at the store", DELIVERY: "Delivery" };
export const PAYMENT_LABEL: Record<OnlinePaymentPreference, string> = { CASH: "Cash", TRANSFER: "Bank transfer / KHQR", ACCOUNT: "On my store account" };

export function OrderStatusBadge({ status, staff = false }: { status: OnlineOrderStatus; staff?: boolean }) {
  const label = staff ? { PENDING: "New", CONFIRMED: "Preparing", READY: "Ready", OUT_FOR_DELIVERY: "Out for delivery", COMPLETED: "Completed", CANCELLED: "Cancelled" }[status] : ORDER_STATUS_LABEL[status];
  return <Badge tone={TONE[status]}>{label}</Badge>;
}

/** Placed → confirmed → ready (or out for delivery) → completed, with the time of each step. */
export function OrderTimeline({ order }: { order: OnlineOrder }) {
  const steps: { label: string; at: string | null }[] = [
    { label: "Order placed", at: order.placedAt },
    { label: "Confirmed by the store", at: order.confirmedAt },
    order.fulfilment === "DELIVERY" ? { label: "Out for delivery", at: order.dispatchedAt } : { label: "Ready for pickup", at: order.readyAt },
    { label: order.fulfilment === "DELIVERY" ? "Delivered" : "Picked up", at: order.completedAt },
  ];
  if (order.status === "CANCELLED") {
    return (
      <ol className="order-timeline">
        <li className="done"><span className="dot"><Check size={12} /></span><div><strong>Order placed</strong><small>{formatDateTime(order.placedAt)}</small></div></li>
        <li className="cancelled"><span className="dot">×</span><div><strong>Cancelled{order.cancelledByCustomer ? " by you" : " by the store"}</strong><small>{order.cancelledAt ? formatDateTime(order.cancelledAt) : ""}{order.cancelReason ? ` · ${order.cancelReason}` : ""}</small></div></li>
      </ol>
    );
  }
  return (
    <ol className="order-timeline">
      {steps.map((step) => (
        <li key={step.label} className={step.at ? "done" : ""}>
          <span className="dot">{step.at ? <Check size={12} /> : null}</span>
          <div>
            <strong>{step.label}</strong>
            <small>{step.at ? formatDateTime(step.at) : "—"}</small>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function QuantityStepper({ value, onChange, step = 1, label }: { value: number; onChange: (value: number) => void; step?: number; label: string }) {
  return (
    <div className="qty-stepper" role="group" aria-label={label}>
      <button type="button" onClick={() => onChange(Math.max(0, Math.round((value - step) * 1000) / 1000))} aria-label="Less">
        <Minus size={14} />
      </button>
      <input
        inputMode="decimal"
        value={value}
        onChange={(e) => {
          const next = Number(e.target.value);
          if (!Number.isNaN(next)) onChange(next);
        }}
        aria-label="Quantity"
      />
      <button type="button" onClick={() => onChange(Math.round((value + step) * 1000) / 1000)} aria-label="More">
        <Plus size={14} />
      </button>
    </div>
  );
}
