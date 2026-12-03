import { Bell, ChevronDown, Command, Search } from "lucide-react";

export function Topbar({ title }: { title: string }) {
  return (
    <header className="topbar">
      <div className="breadcrumbs"><span>Workspace</span><span className="crumb-slash">/</span><strong>{title}</strong></div>
      <div className="topbar-actions">
        <button type="button" className="search-trigger"><Search size={16} /><span>Search anything...</span><kbd><Command size={11} /> K</kbd></button>
        <button type="button" className="icon-button notification-button" aria-label="Notifications"><Bell size={18} /><i /></button>
        <div className="topbar-divider" />
        <button type="button" className="date-filter">This month <ChevronDown size={14} /></button>
      </div>
    </header>
  );
}
