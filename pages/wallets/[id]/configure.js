import { getGetServerSideProps } from '@/api/ssrApollo'
import {
  WalletErrorShell,
  WalletLoadingShell,
  WalletRouteGate,
  WalletConfigureForm,
  WalletDetailPage
} from '@/wallets/client/components'
import { useRouteWallet, useTemplates } from '@/wallets/client/hooks'
import { unurlify } from '@/wallets/lib/util'
import { useMemo } from 'react'

export const getServerSideProps = getGetServerSideProps({ authRequired: true })

export default function WalletConfigurePage () {
  const { wallet: routeWallet, ready, routeId } = useRouteWallet()
  const templates = useTemplates()
  const wallet = useMemo(() => {
    if (routeWallet) return routeWallet
    if (!routeId) return null

    const id = Number(routeId)
    if (!Number.isNaN(id)) return null

    const templateName = unurlify(routeId)
    return templates.find(template => template.name === templateName) ?? null
  }, [routeWallet, routeId, templates])

  return (
    <WalletRouteGate>
      {!ready
        ? (
          <WalletLoadingShell />
          )
        : !wallet
            ? (
              <WalletErrorShell
                title='wallet not found'
                message='this wallet could not be found'
              />
              )
            : (
              <WalletDetailPage wallet={wallet} title='configure'>
                <WalletConfigureForm key={routeId} wallet={wallet} />
              </WalletDetailPage>
              )}
    </WalletRouteGate>
  )
}
