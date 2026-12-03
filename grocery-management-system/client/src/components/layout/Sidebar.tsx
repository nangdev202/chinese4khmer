import { KeyRound, LogOut, ShoppingBasket } from "lucide-react";
import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { useAuth } from "../../app/AuthProvider";
import { useStoreSettings } from "../../app/SettingsProvider";
import { ChangePasswordModal } from "../../features/auth/ChangePasswordModal";
import { initials } from "../../lib/format";
import { navigation, type NavItem } from "../../routes/navigation";

function NavSection({ label, items, small = false, onNavigate }: { label: string; items: NavItem[]; small?: boolean; onNavigate: () => void }) {
  if (items.length === 0) return null;
  return (
    <>
      <div className={`nav-caption${small ? " manage-caption" : ""}`}>{label}</div>
      <nav className="primary-nav" aria-label={`${label.toLowerCase()} navigation`}>
        {items.map(({ label: itemLabel, path, icon: Icon }) => (
          <NavLink key={path} to={path} end={path === "/"} className={({ isActive }) => `nav-link${small ? " nav-link-small" : ""}${isActive ? " active" : ""}`} title={itemLabel} onClick={onNavigate}>
            <Icon size={small ? 16 : 18} strokeWidth={1.8} />
            <span>{itemLabel}</span>
          </NavLink>
        ))}
      </nav>
    </>
  );
}

export function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, can, logout } = useAuth();
  const settings = useStoreSettings();
  const [passwordOpen, setPasswordOpen] = useState(false);
  const visible = navigation.filter((item) => can(...item.permissions));
  const name = user ? `${user.firstName} ${user.lastName}` : "";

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

        <NavSection label="WORKSPACE" items={visible.filter((item) => item.section === "workspace")} onNavigate={onClose} />
        <NavSection label="MANAGE" items={visible.filter((item) => item.section === "manage")} small onNavigate={onClose} />

        <div className="sidebar-bottom">
          <div className="profile-card">
            <div className="profile-avatar">{initials(name)}</div>
            <div className="profile-copy">
              <strong>{name}</strong>
              <small>{user?.role}</small>
            </div>
            <button type="button" className="icon-button" onClick={() => setPasswordOpen(true)} aria-label="Change password" title="Change password">
              <KeyRound size={16} />
            </button>
            <button type="button" className="icon-button" onClick={() => void logout()} aria-label="Sign out" title="Sign out">
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>
      {open && <div className="sidebar-scrim" onClick={onClose} aria-hidden="true" />}
      <ChangePasswordModal open={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </>
  );
}
