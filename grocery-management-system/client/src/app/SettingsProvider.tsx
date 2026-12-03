import { DEFAULT_STORE_SETTINGS, type StoreSettings } from "@grocery/shared";
import { useQuery } from "@tanstack/react-query";
import { createContext, useContext, useEffect, type ReactNode } from "react";
import { settingsApi } from "../lib/api";
import { configureFormatting } from "../lib/format";
import { useAuth } from "./AuthProvider";

export const SETTINGS_KEY = ["settings"];

const SettingsContext = createContext<StoreSettings>(DEFAULT_STORE_SETTINGS);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { data } = useQuery({ queryKey: SETTINGS_KEY, queryFn: settingsApi.get, enabled: !!user, staleTime: 10 * 60_000 });
  const settings = data ?? DEFAULT_STORE_SETTINGS;

  // Configure synchronously so this render already formats with the right currency.
  configureFormatting({ currency: settings.currency, locale: settings.locale });

  useEffect(() => {
    document.documentElement.lang = settings.locale;
  }, [settings.locale]);

  return <SettingsContext.Provider value={settings}>{children}</SettingsContext.Provider>;
}

export const useStoreSettings = () => useContext(SettingsContext);
