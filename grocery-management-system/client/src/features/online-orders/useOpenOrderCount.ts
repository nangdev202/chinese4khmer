import { PERMISSIONS } from "@grocery/shared";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../../app/AuthProvider";
import { onlineOrdersApi } from "../../lib/api";

export const ONLINE_ORDER_COUNTS_KEY = ["online-orders", "counts"];

/** Open online orders by status, polled so new orders show up in the sidebar within a minute. */
export function useOnlineOrderCounts() {
  const { can } = useAuth();
  return useQuery({ queryKey: ONLINE_ORDER_COUNTS_KEY, queryFn: onlineOrdersApi.counts, enabled: can(PERMISSIONS.ONLINE_ORDERS_MANAGE), refetchInterval: 45_000, staleTime: 15_000 });
}

export function useOpenOrderCount() {
  const { data } = useOnlineOrderCounts();
  return data ? data.PENDING + data.CONFIRMED + data.READY + data.OUT_FOR_DELIVERY : 0;
}
