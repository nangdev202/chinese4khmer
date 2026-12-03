import type { BatchStatus, MovementType, PaymentStatus, PurchaseStatus, SaleStatus, StockStatus } from "@grocery/shared";
import { humanize } from "../../lib/format";
import { Badge } from "../ui/Common";

type Tone = "green" | "amber" | "red" | "gray" | "blue" | "purple";

export function StockBadge({ status }: { status: StockStatus }) {
  if (status === "out_of_stock") return <Badge tone="red">Out of stock</Badge>;
  if (status === "low_stock") return <Badge tone="amber">Low stock</Badge>;
  return <Badge tone="green">In stock</Badge>;
}

export function ActiveBadge({ active }: { active: boolean }) {
  return <Badge tone={active ? "green" : "gray"}>{active ? "Active" : "Inactive"}</Badge>;
}

const purchaseTones: Record<PurchaseStatus, Tone> = { DRAFT: "gray", ORDERED: "blue", PARTIALLY_RECEIVED: "amber", RECEIVED: "green", CANCELLED: "red" };
export function PurchaseStatusBadge({ status }: { status: PurchaseStatus }) {
  return <Badge tone={purchaseTones[status]}>{humanize(status)}</Badge>;
}

const saleTones: Record<SaleStatus, Tone> = { DRAFT: "gray", COMPLETED: "green", PARTIALLY_RETURNED: "amber", RETURNED: "purple", VOIDED: "red" };
export function SaleStatusBadge({ status }: { status: SaleStatus }) {
  return <Badge tone={saleTones[status]}>{humanize(status)}</Badge>;
}

const paymentTones: Record<PaymentStatus, Tone> = { PAID: "green", PARTIAL: "amber", UNPAID: "red" };
export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return <Badge tone={paymentTones[status]}>{humanize(status)}</Badge>;
}

export function ExpiryBadge({ days, status }: { days: number | null; status?: BatchStatus }) {
  if (status === "DEPLETED") return <Badge tone="gray">Sold out</Badge>;
  if (status === "QUARANTINED") return <Badge tone="purple">Quarantined</Badge>;
  if (days === null) return <Badge tone="gray" dot={false}>No expiry</Badge>;
  if (days < 0) return <Badge tone="red">Expired {-days}d ago</Badge>;
  if (days === 0) return <Badge tone="red">Expires today</Badge>;
  if (days <= 30) return <Badge tone="amber">{days}d left</Badge>;
  return <Badge tone="green">{days}d left</Badge>;
}

const movementLabels: Record<MovementType, [string, Tone]> = {
  OPENING: ["Opening stock", "gray"],
  PURCHASE_IN: ["Received", "green"],
  SALE_OUT: ["Sold", "blue"],
  SALE_RETURN_IN: ["Customer return", "purple"],
  PURCHASE_RETURN_OUT: ["Returned to supplier", "amber"],
  DAMAGE_OUT: ["Damaged", "red"],
  EXPIRED_OUT: ["Expired", "red"],
  ADJUSTMENT_IN: ["Adjustment +", "gray"],
  ADJUSTMENT_OUT: ["Adjustment −", "gray"],
  TRANSFER_IN: ["Transfer in", "blue"],
  TRANSFER_OUT: ["Transfer out", "blue"],
};
export function MovementBadge({ type }: { type: MovementType }) {
  const [label, tone] = movementLabels[type];
  return (
    <Badge tone={tone} dot={false}>
      {label}
    </Badge>
  );
}
