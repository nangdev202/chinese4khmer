import { PERMISSIONS } from "@grocery/shared";
import { useState } from "react";
import { useAuth } from "../../app/AuthProvider";
import { PageHeader, Tabs } from "../../components/ui/Common";
import { RolesSettings } from "./RolesSettings";
import { StoreSettingsForm } from "./StoreSettingsForm";
import { UnitsSettings } from "./UnitsSettings";
import { UsersSettings } from "./UsersSettings";

type Tab = "store" | "units" | "users" | "roles";

export function SettingsPage() {
  const { can } = useAuth();
  const tabs = [
    can(PERMISSIONS.SETTINGS_MANAGE) && { value: "store" as const, label: "Store" },
    can(PERMISSIONS.PRODUCTS_WRITE) && { value: "units" as const, label: "Units" },
    can(PERMISSIONS.USERS_MANAGE) && { value: "users" as const, label: "Users" },
    can(PERMISSIONS.USERS_MANAGE) && { value: "roles" as const, label: "Roles & permissions" },
  ].filter(Boolean) as { value: Tab; label: string }[];
  const [tab, setTab] = useState<Tab>(tabs[0]?.value ?? "store");

  return (
    <>
      <PageHeader eyebrow="ADMIN" title="Settings" description="Store details, measurement units, staff accounts, and access" />
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      <div className="section-gap">
        {tab === "store" && <StoreSettingsForm />}
        {tab === "units" && <UnitsSettings />}
        {tab === "users" && <UsersSettings />}
        {tab === "roles" && <RolesSettings />}
      </div>
    </>
  );
}
