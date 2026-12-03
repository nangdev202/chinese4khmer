import { walletApi } from '../api'
import { useSession } from '../app/sessionContext'
import { useAsync } from './useAsync'
import { usePaymentsConfig } from './usePaymentsConfig'

/** The signed-in customer's wallet, plus whether wallet payments are switched on. */
export function useWallet() {
  const { customer } = useSession()
  const config = usePaymentsConfig()
  const account = useAsync(
    () => customer ? walletApi.account() : Promise.resolve(null),
    customer?.id ?? 'signed-out',
  )
  return {
    balance: account.data?.balance,
    loading: account.loading,
    reload: account.reload,
    /** Missing on older APIs: treated as enabled. */
    enabled: Boolean(customer) && config?.methods.wallet?.enabled !== false,
  }
}
