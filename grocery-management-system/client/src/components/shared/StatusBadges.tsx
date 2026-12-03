import type { PurchaseStatus, SaleStatus, StockMovementType, StockStatus } from "@grocery/shared";
import { Badge } from "../ui/Common";

export function StockBadge({ status }: { status: StockStatus }) {
  if (status === "out_of_stock") return <Badge tone="red">Out of stock</Badge>;
  if (status === "low_stock") return <Badge tone="amber">Low stock</Badge>;
  return <Badge tone="green">In stock</Badge>;
}

export function ActiveBadge({ active }: { active: boolean }) {
  return <Badge tone={active ? "green" : "gray"}>{active ? "Active" : "Inactive"}</Badge>;
}

const purchaseTones = { DRAFT: "gray", ORDERED: "blue", RECEIVED: "green", CANCELLED: "red" } as const;
export function PurchaseStatusBadge({ status }: { status: PurchaseStatus }) {
  return <Badge tone={purchaseTones[status]}>{status.charAt(0) + status.slice(1).toLowerCase()}</Badge>;
}

const saleTones = { COMPLETED: "green", REFUNDED: "amber", VOIDED: "red" } as const;
export function SaleStatusBadge({ status }: { status: SaleStatus }) {
  return <Badge tone={saleTones[status]}>{status.charAt(0) + status.slice(1).toLowerCase()}</Badge>;
}

const movementLabels: Record<StockMovementType, [string, "green" | "blue" | "amber" | "red" | "purple" | "gray"]> = {
  PURCHASE: ["Received", "green"],
  SALE: ["Sold", "blue"],
  SALE_RETURN: ["Customer return", "purple"],
  PURCHASE_RETURN: ["Returned to supplier", "amber"],
  ADJUSTMENT: ["Adjustment", "gray"],
  DAMAGE: ["Write-off", "red"],
};
export function MovementBadge({ type }: { type: StockMovementType }) {
  const [label, tone] = movementLabels[type];
  return (
    <Badge tone={tone} dot={false}>
      {label}
    </Badge>
  );
}
