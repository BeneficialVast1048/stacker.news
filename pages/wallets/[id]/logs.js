import { getGetServerSideProps } from '@/api/ssrApollo'
import { WalletDetailPage, WalletErrorShell, WalletLoadingShell, WalletLogs, WalletRouteGate } from '@/wallets/client/components'
import { useRouteWallet } from '@/wallets/client/hooks'

export const getServerSideProps = getGetServerSideProps({ authRequired: true })

export default function WalletLogsPage () {
  const { wallet, ready } = useRouteWallet()

  return (
    <WalletRouteGate>
      {!ready
        ? <WalletLoadingShell />
        : !wallet
            ? <WalletErrorShell title='wallet not found' message='this wallet could not be found' />
            : (
              <WalletDetailPage wallet={wallet} title='logs'>
                <WalletLogs wallet={wallet} />
              </WalletDetailPage>
              )}
    </WalletRouteGate>
  )
}
