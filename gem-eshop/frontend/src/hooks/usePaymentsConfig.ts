import { useEffect, useState } from 'react'
import { paymentsApi, type PaymentsConfig } from '../api'

let request: Promise<PaymentsConfig | null> | undefined

/** Payment methods and settings from the API, fetched once per page load and shared. */
export function loadPaymentsConfig() {
  request ??= paymentsApi.config().catch(() => {
    request = undefined // retry on the next call
    return null
  })
  return request
}

export function usePaymentsConfig() {
  const [config, setConfig] = useState<PaymentsConfig | null>(null)
  useEffect(() => {
    let active = true
    void loadPaymentsConfig().then((loaded) => {
      if (active) setConfig(loaded)
    })
    return () => { active = false }
  }, [])
  return config
}
