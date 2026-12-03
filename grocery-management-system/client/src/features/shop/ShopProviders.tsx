import type { ShopCustomer, ShopInfo, ShopLoginInput, ShopProduct, ShopProductUnit, ShopRegisterInput } from "@grocery/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { shopApi } from "./shopApi";

// ─── Shopper sign-in ─────────────────────────────────────────────────────────

type ShopAuthValue = {
  customer: ShopCustomer | null;
  loading: boolean;
  info: ShopInfo | undefined;
  login: (input: ShopLoginInput) => Promise<ShopCustomer>;
  register: (input: ShopRegisterInput) => Promise<ShopCustomer>;
  logout: () => Promise<void>;
};

const ShopAuthContext = createContext<ShopAuthValue | null>(null);
export const SHOP_ME_KEY = ["shop", "me"];

export function ShopAuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const me = useQuery({ queryKey: SHOP_ME_KEY, queryFn: shopApi.me, staleTime: 5 * 60_000, retry: false });
  const info = useQuery({ queryKey: ["shop", "info"], queryFn: shopApi.info, staleTime: 60_000 });

  // Prices depend on who is signed in (wholesale customers), so refresh shop data on sign-in/out.
  const signedIn = useCallback(
    (customer: ShopCustomer | null) => {
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] === "shop" && q.queryKey[1] !== "me" && q.queryKey[1] !== "info" });
      queryClient.setQueryData(SHOP_ME_KEY, customer);
    },
    [queryClient],
  );

  const value = useMemo<ShopAuthValue>(
    () => ({
      customer: me.data ?? null,
      loading: me.isPending,
      info: info.data,
      login: async (input) => {
        const customer = await shopApi.login(input);
        signedIn(customer);
        return customer;
      },
      register: async (input) => {
        const customer = await shopApi.register(input);
        signedIn(customer);
        return customer;
      },
      logout: async () => {
        await shopApi.logout().catch(() => undefined);
        signedIn(null);
      },
    }),
    [me.data, me.isPending, info.data, signedIn],
  );
  return <ShopAuthContext.Provider value={value}>{children}</ShopAuthContext.Provider>;
}

export function useShopAuth() {
  const context = useContext(ShopAuthContext);
  if (!context) throw new Error("useShopAuth must be used inside ShopAuthProvider");
  return context;
}

// ─── Cart (kept in this browser) ─────────────────────────────────────────────

export type CartLine = { productUnitId: string; productId: string; name: string; unitSymbol: string; priceKhr: number; quantity: number; allowsDecimal: boolean };

type CartValue = {
  lines: CartLine[];
  count: number;
  estimateKhr: number;
  add: (product: ShopProduct, unit: ShopProductUnit, quantity?: number) => void;
  setQuantity: (productUnitId: string, quantity: number) => void;
  remove: (productUnitId: string) => void;
  clear: () => void;
  quantityOf: (productUnitId: string) => number;
};

const CART_KEY = "gms-shop-cart";
const CartContext = createContext<CartValue | null>(null);

function readCart(): CartLine[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(CART_KEY) ?? "[]") as CartLine[];
    return Array.isArray(parsed) ? parsed.filter((l) => l && typeof l.productUnitId === "string" && l.quantity > 0) : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>(readCart);

  useEffect(() => {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(lines));
    } catch {
      // Private mode or storage full: the cart still works for this visit.
    }
  }, [lines]);

  // Keep several open tabs in step.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === CART_KEY) setLines(readCart());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const value = useMemo<CartValue>(() => {
    const round = (q: number, decimal: boolean) => (decimal ? Math.round(q * 1000) / 1000 : Math.round(q));
    return {
      lines,
      count: lines.length,
      estimateKhr: lines.reduce((sum, l) => sum + l.priceKhr * l.quantity, 0),
      add: (product, unit, quantity = 1) =>
        setLines((current) => {
          const existing = current.find((l) => l.productUnitId === unit.productUnitId);
          if (existing) return current.map((l) => (l === existing ? { ...l, quantity: round(l.quantity + quantity, l.allowsDecimal), priceKhr: unit.priceKhr } : l));
          return [...current, { productUnitId: unit.productUnitId, productId: product.id, name: product.name, unitSymbol: unit.unitSymbol, priceKhr: unit.priceKhr, quantity: round(quantity, unit.allowsDecimal), allowsDecimal: unit.allowsDecimal }];
        }),
      setQuantity: (productUnitId, quantity) =>
        setLines((current) => (quantity <= 0 ? current.filter((l) => l.productUnitId !== productUnitId) : current.map((l) => (l.productUnitId === productUnitId ? { ...l, quantity: round(quantity, l.allowsDecimal) } : l)))),
      remove: (productUnitId) => setLines((current) => current.filter((l) => l.productUnitId !== productUnitId)),
      clear: () => setLines([]),
      quantityOf: (productUnitId) => lines.find((l) => l.productUnitId === productUnitId)?.quantity ?? 0,
    };
  }, [lines]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used inside CartProvider");
  return context;
}
