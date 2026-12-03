import { ClipboardList, LogIn, MapPin, Phone, ShoppingBag, ShoppingBasket, Store, UserRound } from "lucide-react";
import { useEffect, type ReactElement } from "react";
import { Link, Navigate, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { Spinner } from "../../components/ui/Common";
import { formatKhr } from "../../lib/format";
import { ShopAccountPage } from "./ShopAccountPage";
import { ShopAuthPage } from "./ShopAuthPage";
import { ShopCartPage } from "./ShopCartPage";
import { ShopCatalogPage } from "./ShopCatalogPage";
import { ShopCheckoutPage } from "./ShopCheckoutPage";
import { ShopOrderPage, ShopOrdersPage } from "./ShopOrdersPage";
import { CartProvider, ShopAuthProvider, useCart, useShopAuth } from "./ShopProviders";
import "./shop.css";

/** Pages that need a signed-in shopper send guests to sign in, then back. */
function RequireShopper({ children }: { children: ReactElement }) {
  const { customer, loading } = useShopAuth();
  const location = useLocation();
  if (loading) return <div className="shop-center"><Spinner /></div>;
  if (!customer) return <Navigate to="/shop/login" replace state={{ from: location.pathname }} />;
  return children;
}

function ShopHeader() {
  const { customer, info } = useShopAuth();
  const cart = useCart();
  return (
    <header className="shop-header">
      <div className="shop-header-inner">
        <Link to="/shop" className="shop-brand">
          <span className="brand-mark"><ShoppingBasket size={19} strokeWidth={2.2} /></span>
          <span>
            <strong>{info?.storeName ?? "Our store"}</strong>
            <small>Order online</small>
          </span>
        </Link>
        <nav className="shop-nav" aria-label="Shop">
          <NavLink to="/shop" end className="shop-nav-link"><Store size={17} /><span>Shop</span></NavLink>
          {customer && <NavLink to="/shop/orders" className="shop-nav-link"><ClipboardList size={17} /><span>My orders</span></NavLink>}
          {customer ? (
            <NavLink to="/shop/account" className="shop-nav-link"><UserRound size={17} /><span>{customer.name.split(" ")[0]}</span></NavLink>
          ) : (
            <NavLink to="/shop/login" className="shop-nav-link"><LogIn size={17} /><span>Sign in</span></NavLink>
          )}
          <NavLink to="/shop/cart" className="shop-cart-link">
            <ShoppingBag size={17} />
            <span>{cart.count ? formatKhr(cart.estimateKhr) : "Cart"}</span>
            {cart.count > 0 && <b>{cart.count}</b>}
          </NavLink>
        </nav>
      </div>
    </header>
  );
}

function ShopFooter() {
  const { info } = useShopAuth();
  if (!info) return null;
  return (
    <footer className="shop-footer">
      <div className="shop-footer-inner">
        <strong>{info.storeName}</strong>
        {info.address && <span className="inline-icon"><MapPin size={14} />{info.address}</span>}
        {info.phone && <a className="inline-icon" href={`tel:${info.phone}`}><Phone size={14} />{info.phone}</a>}
      </div>
    </footer>
  );
}

function ShopShell() {
  const { info } = useShopAuth();
  useEffect(() => {
    document.title = info ? `${info.storeName} · Shop online` : "Shop online";
  }, [info]);
  const closed = info && !info.enabled;
  return (
    <div className="shop-shell">
      <ShopHeader />
      <main className="shop-main">
        {closed ? (
          <div className="shop-closed panel">
            <Store size={28} />
            <h1>The online shop is closed right now</h1>
            <p>Please visit us{info.phone ? <> or call <a href={`tel:${info.phone}`}>{info.phone}</a></> : null}. You can still check your past orders.</p>
            <Link to="/shop/orders" className="button button-secondary">My orders</Link>
          </div>
        ) : null}
        <Routes>
          <Route index element={closed ? null : <ShopCatalogPage />} />
          <Route path="cart" element={<ShopCartPage />} />
          <Route path="checkout" element={<RequireShopper><ShopCheckoutPage /></RequireShopper>} />
          <Route path="login" element={<ShopAuthPage />} />
          <Route path="orders" element={<RequireShopper><ShopOrdersPage /></RequireShopper>} />
          <Route path="orders/:id" element={<RequireShopper><ShopOrderPage /></RequireShopper>} />
          <Route path="account" element={<RequireShopper><ShopAccountPage /></RequireShopper>} />
          <Route path="*" element={<Navigate to="/shop" replace />} />
        </Routes>
      </main>
      <ShopFooter />
    </div>
  );
}

/** The customer-facing online shop at /shop. Separate sign-in from the back office. */
export function ShopApp() {
  return (
    <ShopAuthProvider>
      <CartProvider>
        <ShopShell />
      </CartProvider>
    </ShopAuthProvider>
  );
}
