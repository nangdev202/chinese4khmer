import { LogOut, ShoppingBasket } from "lucide-react";
import { Link, NavLink } from "react-router-dom";
import { useAuth } from "../../app/AuthProvider";
import { useStoreSettings } from "../../app/SettingsProvider";
import { useOpenOrderCount } from "../../features/online-orders/useOpenOrderCount";
import { initials } from "../../lib/format";
import { canOpen, NAV_SECTIONS, navigation, type NavItem } from "../../routes/navigation";

function NavSection({ label, items, small = false, onNavigate }: { label: string; items: NavItem[]; small?: boolean; onNavigate: () => void }) {
  const openOrders = useOpenOrderCount();
  if (items.length === 0) return null;
  return (
    <>
      <div className={`nav-caption${small ? " manage-caption" : ""}`}>{label}</div>
      <nav className="primary-nav" aria-label={`${label.toLowerCase()} navigation`}>
        {items.map(({ label: itemLabel, path, icon: Icon, badge }) => (
          <NavLink key={path} to={path} end={path === "/"} className={({ isActive }) => `nav-link${small ? " nav-link-small" : ""}${isActive ? " active" : ""}`} title={itemLabel} onClick={onNavigate}>
            <Icon size={small ? 16 : 18} strokeWidth={1.8} />
            <span>{itemLabel}</span>
            {badge === "onlineOrders" && openOrders > 0 && <b className="nav-badge" aria-label={`${openOrders} open`}>{openOrders > 99 ? "99+" : openOrders}</b>}
          </NavLink>
        ))}
      </nav>
    </>
  );
}

export function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, can, logout } = useAuth();
  const settings = useStoreSettings();
  const visible = navigation.filter((item) => !item.hidden && canOpen(item, can));
  const name = user ? user.fullName : "";
  return (
    <>
      <aside className={`sidebar${open ? " sidebar-open" : ""}`}>
        <Link to="/" className="brand" onClick={onClose}>
          <span className="brand-mark">
            <ShoppingBasket size={21} strokeWidth={2.2} />
          </span>
          <span className="brand-name">
            grove<span>.</span>
          </span>
        </Link>

        <div className="store-switcher">
          <span className="store-avatar">{initials(settings.storeName) || "G"}</span>
          <span className="store-copy">
            <strong>{settings.storeName}</strong>
            <small>{settings.address || "Your store"}</small>
          </span>
        </div>

        {NAV_SECTIONS.map((section, index) => (
          <NavSection key={section.id} label={section.label} items={visible.filter((item) => item.section === section.id)} small={index > 0} onNavigate={onClose} />
        ))}

        <div className="sidebar-bottom">
          <div className="profile-card">
            <Link to="/account" className="profile-link" onClick={onClose} title="My profile, password and devices">
              <div className="profile-avatar">{initials(name)}</div>
              <div className="profile-copy">
                <strong>{name}</strong>
                {user?.roles && user.roles.length > 0 && <small>{user.roles.join(", ")}</small>}
              </div>
            </Link>
            <button type="button" className="icon-button" onClick={() => void logout()} aria-label="Sign out" title="Sign out">
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>
      {open && <div className="sidebar-scrim" onClick={onClose} aria-hidden="true" />}
    </>
  );
}
