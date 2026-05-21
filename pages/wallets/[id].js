import { getGetServerSideProps } from '@/api/ssrApollo'
import { WalletLoadingShell } from '@/wallets/client/components'
import { useRouter } from 'next/router'
import { useEffect } from 'react'

export const getServerSideProps = getGetServerSideProps({ authRequired: true })

export default function WalletSelectedPage () {
  const router = useRouter()
  const routeId = Array.isArray(router.query.id) ? router.query.id[0] : router.query.id

  useEffect(() => {
    if (!router.isReady || !routeId) return
    router.replace(`/wallets/${routeId}/configure`)
  }, [routeId, router])

  return <WalletLoadingShell />
}
