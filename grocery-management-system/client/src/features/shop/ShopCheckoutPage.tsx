import type { OnlineFulfilment, OnlinePaymentPreference } from "@grocery/shared";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Spinner } from "../../components/ui/Common";
import { FormError, TextAreaField, TextField } from "../../components/ui/Form";
import { useFormState } from "../../hooks/useForm";
import { formatKhr } from "../../lib/format";
import { CartSummary, useCartQuote } from "./ShopCartPage";
import { shopApi } from "./shopApi";
import { useCart, useShopAuth } from "./ShopProviders";
import { FULFILMENT_LABEL, PAYMENT_LABEL } from "./shopUi";

export function ShopCheckoutPage() {
  const { customer, info } = useShopAuth();
  const cart = useCart();
  const quote = useCartQuote();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // One id per checkout visit, so a double-click or a retry after a network blip can't order twice.
  const clientOrderId = useMemo(() => crypto.randomUUID(), []);
  const [pending, setPending] = useState(false);
  const form = useFormState({
    fulfilment: (info?.pickup ? "PICKUP" : "DELIVERY") as OnlineFulfilment,
    paymentPreference: "CASH" as OnlinePaymentPreference,
    contactName: customer?.name ?? "",
    contactPhone: customer?.phone ?? "",
    deliveryAddress: customer?.address ?? "",
    preferredTime: "",
    notes: "",
  });

  if (cart.lines.length === 0) return <Navigate to="/shop/cart" replace />;
  if (!customer || !info) return <Spinner />;

  const { values, set, bind } = form;
  const total = quote.data?.total ?? 0;
  const canUseAccount = info.allowAccount && customer.availableCreditKhr >= total;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    try {
      const order = await shopApi.placeOrder({
        clientOrderId,
        items: cart.lines.map((l) => ({ productUnitId: l.productUnitId, quantity: l.quantity })),
        fulfilment: values.fulfilment,
        paymentPreference: values.paymentPreference,
        contactName: values.contactName,
        contactPhone: values.contactPhone,
        deliveryAddress: values.fulfilment === "DELIVERY" ? values.deliveryAddress : null,
        preferredTime: values.preferredTime || null,
        notes: values.notes || null,
      });
      cart.clear();
      await queryClient.invalidateQueries({ queryKey: ["shop"] });
      navigate(`/shop/orders/${order.id}`, { replace: true, state: { placed: true } });
    } catch (error) {
      form.applyError(error);
      void quote.refetch();
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="shop-page">
      <div className="shop-page-head"><h1>Checkout</h1><Link to="/shop/cart" className="button button-secondary button-sm">Back to cart</Link></div>
      <form className="shop-two-col" onSubmit={submit}>
        <section className="panel form-stack">
          <FormError message={form.formError} />
          <fieldset className="choice-group">
            <legend>How do you want it?</legend>
            {(["PICKUP", "DELIVERY"] as const).filter((f) => (f === "PICKUP" ? info.pickup : info.delivery)).map((f) => (
              <label key={f} className={`choice-card${values.fulfilment === f ? " active" : ""}`}>
                <input type="radio" name="fulfilment" checked={values.fulfilment === f} onChange={() => set("fulfilment", f)} />
                <span><strong>{FULFILMENT_LABEL[f]}</strong><small>{f === "PICKUP" ? info.address || "At the store" : "To your address"}</small></span>
              </label>
            ))}
          </fieldset>
          <div className="form-grid">
            <TextField label="Name" {...bind("contactName")} required />
            <TextField label="Phone" {...bind("contactPhone")} required inputMode="tel" />
            {values.fulfilment === "DELIVERY" && <TextAreaField className="span-2" label="Delivery address" {...bind("deliveryAddress")} required rows={2} />}
            <TextField className="span-2" label={values.fulfilment === "DELIVERY" ? "Preferred delivery time" : "Preferred pickup time"} optional placeholder="e.g. Today after 5pm" {...bind("preferredTime")} />
            <TextAreaField className="span-2" label="Notes for the store" optional rows={2} {...bind("notes")} />
          </div>
          <fieldset className="choice-group">
            <legend>How will you pay?</legend>
            {(["CASH", "TRANSFER", "ACCOUNT"] as const).filter((p) => p !== "ACCOUNT" || info.allowAccount).map((p) => {
              const disabled = p === "ACCOUNT" && !canUseAccount;
              return (
                <label key={p} className={`choice-card${values.paymentPreference === p ? " active" : ""}${disabled ? " disabled" : ""}`}>
                  <input type="radio" name="payment" disabled={disabled} checked={values.paymentPreference === p} onChange={() => set("paymentPreference", p)} />
                  <span>
                    <strong>{PAYMENT_LABEL[p]}</strong>
                    <small>
                      {p === "CASH" ? (values.fulfilment === "DELIVERY" ? "Pay the driver" : "Pay at pickup") : p === "TRANSFER" ? "Pay when the store confirms" : `Available credit ${formatKhr(customer.availableCreditKhr)}`}
                    </small>
                  </span>
                </label>
              );
            })}
          </fieldset>
        </section>
        <aside className="panel cart-side">
          <h2>{cart.lines.length} item{cart.lines.length === 1 ? "" : "s"}</h2>
          <ul className="plain-list checkout-items">
            {(quote.data?.lines ?? []).map((l) => (
              <li key={l.productUnitId}><span>{l.quantity} {l.unitSymbol} · {l.name}</span><span>{formatKhr(l.lineTotal)}</span></li>
            ))}
          </ul>
          {quote.data && <CartSummary {...quote.data} usdRate={info.usdRate} />}
          {quote.data && quote.data.problems.length > 0 && (
            <div className="alert alert-warning cart-problems"><ul>{quote.data.problems.map((p) => <li key={p}>{p}</li>)}</ul></div>
          )}
          <button type="submit" className="button button-primary button-lg button-block" disabled={pending || !quote.data || quote.data.problems.length > 0}>
            <CheckCircle2 size={17} /> {pending ? "Placing order…" : `Place order · ${formatKhr(total)}`}
          </button>
          <p className="muted small-print">The store will confirm your order. You can cancel it until then.</p>
        </aside>
      </form>
    </div>
  );
}
