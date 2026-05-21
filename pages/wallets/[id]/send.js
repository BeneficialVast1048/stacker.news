import Link from 'next/link'
import { getGetServerSideProps } from '@/api/ssrApollo'
import { useMe } from '@/components/me'
import { WalletActionShell, WalletErrorShell, WalletLoadingShell, WalletRouteGate } from '@/wallets/client/components'
import { formatWalletBalance, useWalletCardBalance } from '@/wallets/client/components/wallet-balance'
import { SendForm } from '@/wallets/client/components/send'
import { useRouteWallet, useWalletCapabilities } from '@/wallets/client/hooks'
import styles from '@/styles/wallet.module.css'
import BountyIcon from '@/svgs/bounty-bag.svg'
import { numWithUnits } from '@/lib/format'
import { REWARD_SATS_KEY } from '@/wallets/lib/routes'

export const getServerSideProps = getGetServerSideProps({ authRequired: true })

export default function WalletSendPage () {
  const { wallet, ready, routeId } = useRouteWallet()
  const isRewardSats = routeId === REWARD_SATS_KEY
  let content
  if (!ready) {
    content = <WalletLoadingShell />
  } else if (isRewardSats) {
    content = <RewardSatsSend />
  } else if (!wallet) {
    content = <WalletErrorShell title='wallet not found' message='this wallet could not be found' />
  } else {
    content = <WalletSend wallet={wallet} />
  }

  return (
    <WalletRouteGate walletsRequired={ready && !isRewardSats}>
      {content}
    </WalletRouteGate>
  )
}

function WalletSend ({ wallet }) {
  const { canSend, sendProtocol } = useWalletCapabilities(wallet)
  const { balance } = useWalletCardBalance(wallet)
  const available = balance ? { amount: formatWalletBalance(balance) } : undefined
  if (!canSend) {
    return (
      <WalletActionShell wallet={wallet} title='send' available={available}>
        <div className='text-muted text-center'>
          This wallet cannot send right now. Check this wallet's configure page and logs.
        </div>
      </WalletActionShell>
    )
  }

  return (
    <WalletActionShell wallet={wallet} title='send' available={available}>
      <SendForm source='external' wallet={wallet} protocol={sendProtocol} />
    </WalletActionShell>
  )
}

function RewardSatsSend () {
  const { me } = useMe()
  const availableSats = Math.max((me?.privates?.sats ?? 0) - (me?.privates?.credits ?? 0), 0)
  const identity = (
    <>
      <BountyIcon className={styles.internalWalletIcon} width={18} height={18} />
      <span className={styles.walletRowName}>reward sats</span>
    </>
  )

  if (availableSats <= 0) {
    return (
      <WalletActionShell title='send' identity={identity}>
        <div className={`d-flex flex-column align-items-center justify-content-center gap-4 flex-fill fs-4 ${styles.walletActionSuccess}`}>
          <div>you have no reward sats to withdraw</div>
          <Link href='/wallets/reward-sats' className='btn btn-secondary'>
            back to wallet
          </Link>
        </div>
      </WalletActionShell>
    )
  }

  return (
    <WalletActionShell
      title='send'
      identity={identity}
      available={{ amount: numWithUnits(availableSats, { abbreviate: false, format: true, unitSingular: 'sat', unitPlural: 'sats' }) }}
    >
      <SendForm source='reward-sats' availableSats={availableSats} />
    </WalletActionShell>
  )
}
