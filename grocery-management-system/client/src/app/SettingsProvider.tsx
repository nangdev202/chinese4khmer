import { DEFAULT_STORE_SETTINGS, type StoreSettings } from "@grocery/shared";
import { useQuery } from "@tanstack/react-query";
import { createContext, useContext, type ReactNode } from "react";
import { settingsApi } from "../lib/api";
import { useAuth } from "./AuthProvider";

export const SETTINGS_KEY = ["settings"];

const FALLBACK: StoreSettings = {
  ...DEFAULT_STORE_SETTINGS,
  storeName: "Grocery Store",
  storeCode: "MAIN",
  phone: "",
  email: "",
  address: "",
  timezone: "Asia/Phnom_Penh",
  baseCurrency: "KHR",
  usdRate: 4100,
};

const SettingsContext = createContext<StoreSettings>(FALLBACK);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { data } = useQuery({ queryKey: SETTINGS_KEY, queryFn: settingsApi.get, enabled: !!user, staleTime: 5 * 60_000 });
  return <SettingsContext.Provider value={data ?? FALLBACK}>{children}</SettingsContext.Provider>;
}

export const useStoreSettings = () => useContext(SettingsContext);
