import { ChevronDown, CircleHelp, ShoppingBasket } from "lucide-react";
import { Link, NavLink } from "react-router-dom";
import { navigation, type NavItem } from "../../routes/navigation";

const navClass = (extra = "") => ({ isActive }: { isActive: boolean }) => `nav-link${extra}${isActive ? " active" : ""}`;

function NavSection({ label, items, small = false }: { label: string; items: NavItem[]; small?: boolean }) {
  return (
    <>
      <div className={`nav-caption${small ? " manage-caption" : ""}`}>{label}</div>
      <nav className="primary-nav" aria-label={`${label.toLowerCase()} navigation`}>
        {items.map(({ label: itemLabel, path, icon: Icon }) =>
          small ? (
            <NavLink key={path} to={path} className={navClass(" nav-link-small")} title={itemLabel}>
              <span className="nav-dot" />
              <span>{itemLabel}</span>
            </NavLink>
          ) : (
            <NavLink key={path} to={path} end={path === "/"} className={navClass()} title={itemLabel}>
              <Icon size={18} strokeWidth={1.8} />
              <span>{itemLabel}</span>
            </NavLink>
          ),
        )}
      </nav>
    </>
  );
}

export function Sidebar() {
  return (
    <aside className="sidebar">
      <Link to="/" className="brand">
        <span className="brand-mark"><ShoppingBasket size={21} strokeWidth={2.2} /></span>
        <span className="brand-name">grove<span>.</span></span>
      </Link>

      <button type="button" className="store-switcher">
        <span className="store-avatar">G</span>
        <span className="store-copy"><strong>Green Grocer</strong><small>Downtown store</small></span>
        <ChevronDown size={16} className="muted-icon" />
      </button>

      <NavSection label="WORKSPACE" items={navigation.filter((item) => item.section === "workspace")} />
      <NavSection label="MANAGE" items={navigation.filter((item) => item.section === "manage")} small />

      <div className="sidebar-bottom">
        <button type="button" className="help-link"><CircleHelp size={17} /> Help center</button>
        <div className="profile-card">
          <div className="profile-avatar">JD</div>
          <div className="profile-copy"><strong>Jamie Davis</strong><small>Store manager</small></div>
          <button type="button" className="icon-button profile-menu" aria-label="Profile menu"><ChevronDown size={16} /></button>
        </div>
      </div>
    </aside>
  );
}
