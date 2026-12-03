import { PERMISSIONS } from "@grocery/shared";
import { useState } from "react";
import { useAuth } from "../../app/AuthProvider";
import { PageHeader, Tabs } from "../../components/ui/Common";
import { AdminOverview } from "./AdminOverview";
import { AuditLog } from "./AuditLog";
import { OnlineShopSettings } from "./OnlineShopSettings";
import { DevicesSettings } from "./DevicesSettings";
import { MoneySettings } from "./MoneySettings";
import { RolesSettings } from "./RolesSettings";
import { StoreSettingsForm } from "./StoreSettingsForm";
import { UnitsSettings } from "./UnitsSettings";
import { UsersSettings } from "./UsersSettings";

type Tab = "overview" | "store" | "online" | "money" | "units" | "users" | "roles" | "devices" | "audit";

export function SettingsPage() {
  const { can } = useAuth();
  const tabs = [
    can(PERMISSIONS.SETTINGS_MANAGE, PERMISSIONS.USERS_MANAGE) && { value: "overview" as const, label: "Overview" },
    can(PERMISSIONS.SETTINGS_MANAGE) && { value: "store" as const, label: "Store" },
    can(PERMISSIONS.SETTINGS_MANAGE) && { value: "online" as const, label: "Online shop" },
    can(PERMISSIONS.SETTINGS_MANAGE) && { value: "money" as const, label: "Currency & payments" },
    can(PERMISSIONS.PRODUCTS_UPDATE) && { value: "units" as const, label: "Units" },
    can(PERMISSIONS.USERS_MANAGE) && { value: "users" as const, label: "Users" },
    can(PERMISSIONS.USERS_MANAGE) && { value: "roles" as const, label: "Roles & permissions" },
    can(PERMISSIONS.SETTINGS_MANAGE) && { value: "devices" as const, label: "Tills & sync" },
    can(PERMISSIONS.AUDIT_VIEW) && { value: "audit" as const, label: "Audit log" },
  ].filter(Boolean) as { value: Tab; label: string }[];
  const [tab, setTab] = useState<Tab>(tabs[0]?.value ?? "store");

  return (
    <>
      <PageHeader eyebrow="ADMIN" title="Settings" description="Who's online, store details, the online shop, exchange rate, payment methods, units, staff, access and tills" />
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      <div className="section-gap">
        {tab === "overview" && <AdminOverview />}
        {tab === "store" && <StoreSettingsForm />}
        {tab === "online" && <OnlineShopSettings />}
        {tab === "money" && <MoneySettings />}
        {tab === "units" && <UnitsSettings />}
        {tab === "users" && <UsersSettings />}
        {tab === "roles" && <RolesSettings />}
        {tab === "devices" && <DevicesSettings />}
        {tab === "audit" && <AuditLog />}
      </div>
    </>
  );
}
