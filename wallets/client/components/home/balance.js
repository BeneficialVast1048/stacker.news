import classNames from 'classnames'
import { useMe } from '@/components/me'
import { numWithUnits } from '@/lib/format'
import { formatWalletBalance, formatWalletBalanceLoading } from '@/wallets/client/components/wallet-balance'
import styles from '@/styles/wallet.module.css'
import { COWBOY_CREDITS_KEY, REWARD_SATS_KEY } from '@/wallets/lib/routes'

export function InternalWalletRowBalance ({ entry }) {
  if (entry.kind !== 'internal') return <div className={styles.walletRowBalance} />
  const { amount, units } = useInternalWalletBalance(entry)
  const rowUnits = entry.key === COWBOY_CREDITS_KEY
    ? { unitSingular: 'CC', unitPlural: 'CCs' }
    : units

  return (
    <div className={styles.walletRowBalance}>
      {numWithUnits(amount, { abbreviate: true, format: true, ...rowUnits })}
    </div>
  )
}

export function ExternalWalletBalance ({ walletBalance }) {
  return <BigBalance {...externalWalletBalanceDisplay(walletBalance)} />
}

function externalWalletBalanceDisplay (walletBalance) {
  const { balance, loading = true, error } = walletBalance ?? {}
  if (balance) {
    const { amount, unit } = formatWalletBalanceParts(balance)
    return {
      state: 'ready',
      amount,
      unit
    }
  }

  if (loading) {
    return { state: 'loading', amount: formatWalletBalanceLoading(), unit: 'sats' }
  }

  if (error) {
    return {
      state: 'error',
      message: error === 'permanent' ? 'balance access denied' : 'balance temporarily unavailable',
      secondary: error === 'permanent' ? "check this wallet's permissions on the configure page" : 'check your connection and try again'
    }
  }

  return { state: 'unavailable', message: 'balance not exposed by this connection' }
}

function formatWalletBalanceParts (balance) {
  if (balance.currency !== 'BTC') {
    return { amount: formatWalletBalance(balance), unit: balance.currency }
  }

  const formatted = formatWalletBalance(balance)
  const [, amount, unit] = formatted.match(/^(.+) (sat|sats)$/) ?? []
  return {
    amount: amount ?? formatted,
    unit: unit ?? (balance.amount === 1 ? 'sat' : 'sats')
  }
}

export function InternalWalletBalance ({ entry }) {
  const { amount, units } = useInternalWalletBalance(entry)

  return (
    <BigBalance
      state='ready'
      amount={new Intl.NumberFormat().format(amount)}
      unit={amount === 1 ? units.unitSingular : units.unitPlural}
    />
  )
}

function BigBalance ({ state, amount, unit, message, secondary }) {
  if (state === 'ready' || state === 'loading') {
    return (
      <div className={classNames(styles.bigBalance, state === 'loading' && styles.bigBalanceLoading)} aria-live={state === 'loading' ? 'polite' : undefined}>
        <BigBalanceAmount>{amount}</BigBalanceAmount>
        <span className={styles.bigBalanceUnit}>{unit}</span>
      </div>
    )
  }

  return (
    <div className={styles.bigBalanceUnavailable}>
      <div className={styles.bigBalanceUnavailableDash}>—</div>
      <div className={styles.bigBalanceUnavailableMessage}>{message}</div>
      {secondary && <div className={styles.bigBalanceErrorMessageSecondary}>{secondary}</div>}
    </div>
  )
}

function BigBalanceAmount ({ children }) {
  const length = String(children).length

  return (
    <span className={styles.bigBalanceAmount} style={{ '--balance-chars': length }}>
      {children}
    </span>
  )
}

function useInternalWalletBalance (entry) {
  const { me } = useMe()
  const amount = entry.key === REWARD_SATS_KEY
    ? (me?.privates?.sats ?? 0) - (me?.privates?.credits ?? 0)
    : me?.privates?.credits ?? 0
  const units = entry.key === REWARD_SATS_KEY
    ? { unitSingular: 'sat', unitPlural: 'sats' }
    : { unitSingular: 'cowboy credit', unitPlural: 'cowboy credits' }

  return { amount, units }
}
