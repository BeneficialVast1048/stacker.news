import { getGetServerSideProps } from '@/api/ssrApollo'
import { WalletHome } from '@/wallets/client/components/wallet-home'

export const getServerSideProps = getGetServerSideProps({ authRequired: true })

export default function Wallet () {
  return <WalletHome />
}
