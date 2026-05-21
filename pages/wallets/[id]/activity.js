import { getGetServerSideProps } from '@/api/ssrApollo'
import { SATISTICS } from '@/fragments/payIn'
import MoreFooter from '@/components/more-footer'
import PayInTable, { PayInSkeleton } from '@/components/payIn/table'
import { WalletDetailPage, WalletErrorShell, WalletLoadingShell, WalletRouteGate } from '@/wallets/client/components'
import { useRouteWallet } from '@/wallets/client/hooks'
import { useQuery } from '@apollo/client/react'
import { useCallback, useMemo } from 'react'

export const getServerSideProps = getGetServerSideProps({ authRequired: true })

export default function WalletActivityPage () {
  const { wallet, ready } = useRouteWallet()

  return (
    <WalletRouteGate>
      {!ready
        ? <WalletLoadingShell />
        : !wallet
            ? <WalletErrorShell title='wallet not found' message='this wallet could not be found' />
            : (
              <WalletDetailPage wallet={wallet} title='activity'>
                <WalletActivity wallet={wallet} />
              </WalletDetailPage>
              )}
    </WalletRouteGate>
  )
}

function WalletActivity ({ wallet }) {
  const variables = useMemo(() => ({ walletId: wallet.id }), [wallet.id])
  const { data, fetchMore, loading } = useQuery(SATISTICS, { variables })
  const payIns = data?.satistics?.payIns
  const cursor = data?.satistics?.cursor
  const fetchMoreActivity = useCallback(({ variables: nextVariables }) => {
    return fetchMore({ variables: { ...variables, ...nextVariables } })
  }, [fetchMore, variables])

  if (loading && !payIns) return <PayInSkeleton header />

  return payIns?.length > 0
    ? (
      <>
        <PayInTable payIns={payIns} />
        <MoreFooter cursor={cursor} count={payIns?.length} fetchMore={fetchMoreActivity} Skeleton={PayInSkeleton} />
      </>
      )
    : <p className='text-muted mb-0'>no activity</p>
}
