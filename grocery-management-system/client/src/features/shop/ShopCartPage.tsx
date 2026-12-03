import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AlertTriangle, ShoppingBag, Trash2 } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { EmptyState, Spinner } from "../../components/ui/Common";
import { errorMessage } from "../../lib/api-client";
import { formatKhr, formatUsd } from "../../lib/format";
import { shopApi } from "./shopApi";
import { useCart, useShopAuth } from "./ShopProviders";
import { QuantityStepper } from "./shopUi";

/** Server-checked cart: today's prices for this shopper, stock problems and the minimum order. */
export function useCartQuote() {
  const cart = useCart();
  const { customer } = useShopAuth();
  const items = cart.lines.map((l) => ({ productUnitId: l.productUnitId, quantity: l.quantity }));
  return useQuery({
    queryKey: ["shop", "quote", customer?.id ?? "guest", items],
    queryFn: () => shopApi.quote(items),
    enabled: items.length > 0,
    placeholderData: keepPreviousData,
  });
}

export function CartSummary({ subtotal, discount, tax, total, usdRate }: { subtotal: number; discount: number; tax: number; total: number; usdRate: number }) {
  return (
    <dl className="cart-summary">
      <div><dt>Subtotal</dt><dd>{formatKhr(subtotal)}</dd></div>
      {discount > 0 && <div><dt>Discount</dt><dd>−{formatKhr(discount)}</dd></div>}
      {tax > 0 && <div><dt>Tax</dt><dd>{formatKhr(tax)}</dd></div>}
      <div className="cart-total"><dt>Total</dt><dd>{formatKhr(total)}{usdRate > 0 && <small>≈ {formatUsd(total / usdRate)}</small>}</dd></div>
    </dl>
  );
}

export function ShopCartPage() {
  const cart = useCart();
  const { customer, info } = useShopAuth();
  const navigate = useNavigate();
  const quote = useCartQuote();

  if (cart.lines.length === 0) {
    return (
      <div className="shop-page">
        <EmptyState icon={ShoppingBag} title="Your cart is empty" description="Add a few things from the shop and they'll show up here." action={<Link to="/shop" className="button button-primary">Start shopping</Link>} />
      </div>
    );
  }

  const lineOf = (id: string) => quote.data?.lines.find((l) => l.productUnitId === id);
  const blocked = !quote.data || quote.data.problems.length > 0 || quote.isFetching || !info?.enabled;

  return (
    <div className="shop-page">
      <div className="shop-page-head">
        <h1>Your cart</h1>
        <button type="button" className="button button-secondary button-sm" onClick={cart.clear}>Empty cart</button>
      </div>
      <div className="shop-two-col">
        <section className="panel cart-lines">
          {cart.lines.map((line) => {
            const checked = lineOf(line.productUnitId);
            return (
              <div key={line.productUnitId} className={`cart-line${checked?.problem ? " has-problem" : ""}`}>
                <div className="cart-line-name">
                  <strong>{line.name}</strong>
                  <small>{formatKhr(checked?.unitPrice ?? line.priceKhr)} / {line.unitSymbol}</small>
                  {checked?.problem && <small className="text-negative inline-icon"><AlertTriangle size={13} />{checked.problem}</small>}
                </div>
                <QuantityStepper label={`${line.name} quantity`} value={line.quantity} step={1} onChange={(q) => cart.setQuantity(line.productUnitId, q)} />
                <div className="cart-line-total">{formatKhr(checked?.lineTotal ?? line.priceKhr * line.quantity)}</div>
                <button type="button" className="icon-button" onClick={() => cart.remove(line.productUnitId)} aria-label={`Remove ${line.name}`}><Trash2 size={15} /></button>
              </div>
            );
          })}
        </section>
        <aside className="panel cart-side">
          <h2>Order summary</h2>
          {quote.isPending ? (
            <Spinner />
          ) : quote.error ? (
            <div className="alert alert-error">{errorMessage(quote.error)}</div>
          ) : (
            <>
              <CartSummary {...quote.data} usdRate={info?.usdRate ?? 0} />
              {quote.data.problems.length > 0 && (
                <div className="alert alert-warning cart-problems">
                  <ul>{quote.data.problems.map((p) => <li key={p}>{p}</li>)}</ul>
                </div>
              )}
            </>
          )}
          <button type="button" className="button button-primary button-lg button-block" disabled={blocked} onClick={() => navigate(customer ? "/shop/checkout" : "/shop/login", { state: { from: "/shop/checkout" } })}>
            {customer ? "Checkout" : "Sign in to checkout"}
          </button>
          <Link to="/shop" className="button button-secondary button-block">Keep shopping</Link>
          <p className="muted small-print">Prices are confirmed when you place the order. Stock is held for you once the order is placed.</p>
        </aside>
      </div>
    </div>
  );
}
