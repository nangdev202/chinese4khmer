import { apiRequest } from './client'

/** Store switches set in the admin panel (GET /api/store/settings). */
export type PublicStoreSettings = {
  announcement: { en: string; km: string } | null
  ordering: { enabled: boolean; message?: string }
  paymentMethods?: { khqr: boolean; card: boolean; telegram: boolean; wallet: boolean }
}

export const storeApi = {
  settings() {
    return apiRequest<PublicStoreSettings>('/store/settings')
  },
}
