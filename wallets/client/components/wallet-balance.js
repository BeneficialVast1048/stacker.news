import { useWalletDelete } from '@/wallets/client/hooks'
import protocols from '@/wallets/client/protocols'
import { numWithUnits } from '@/lib/format'
import { isWallet, orderedSendProtocols } from '@/wallets/lib/util'
import { ObstacleButtons } from '@/components/obstacle'
import { useToast } from '@/components/toast'
import { useEffect, useMemo, useState } from 'react'
import { FetchTimeoutError } from '@/lib/fetch'
import { WalletPermissionsError, WalletValidationError } from '@/wallets/client/errors'

const walletBalanceCache = new Map()

function walletBalanceCacheKey (wallet, protocol) {
  return `${wallet.id}:${protocol.name}:${protocol.id ?? 'new'}:${stableConfigString(protocol.config)}`
}

export function invalidateWalletBalanceCache (protocol) {
  if (!protocol) return

  const protocolKey = `:${protocol.name}:${protocol.id ?? 'new'}:`
  for (const key of walletBalanceCache.keys()) {
    if (key.includes(protocolKey)) walletBalanceCache.delete(key)
  }
}

function stableConfigString (config = {}) {
  return JSON.stringify(Object.keys(config).sort().reduce((acc, key) => {
    acc[key] = config[key]
    return acc
  }, {}))
}

function classifyWalletBalanceError (err) {
  if (err instanceof WalletPermissionsError || err instanceof WalletValidationError) {
    return 'permanent'
  }

  if ([401, 403, 404].includes(err?.status)) {
    return 'permanent'
  }

  if (err instanceof FetchTimeoutError || err?.name === 'TypeError') {
    return 'temporary'
  }

  if (err?.status >= 500 || [408, 429].includes(err?.status)) {
    return 'temporary'
  }

  return 'temporary'
}

export function useWalletCardBalance (wallet) {
  const sendProtocol = useMemo(() => pickBalanceProtocol(wallet), [wallet])
  const cacheKey = sendProtocol ? walletBalanceCacheKey(wallet, sendProtocol) : null
  const [balance, setBalance] = useState(() => cacheKey ? walletBalanceCache.get(cacheKey) ?? null : null)
  const [loading, setLoading] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!sendProtocol) {
      setBalance(null)
      setLoading(false)
      setUnavailable(true)
      setError(null)
      return
    }

    const controller = new AbortController()
    let cancelled = false
    const cachedBalance = walletBalanceCache.get(cacheKey)

    setBalance(cachedBalance ?? null)
    setLoading(cachedBalance === undefined)
    setUnavailable(false)
    setError(null)
    fetchWalletBalance(sendProtocol, { signal: controller.signal })
      .then(nextBalance => {
        if (cancelled) return
        if (nextBalance !== null && nextBalance !== undefined) {
          walletBalanceCache.set(cacheKey, nextBalance)
          setBalance(nextBalance)
          setUnavailable(false)
          setError(null)
        } else {
          setBalance(cachedBalance ?? null)
          setUnavailable(cachedBalance === undefined)
          setError(null)
        }
        setLoading(false)
      })
      .catch(err => {
        if (cancelled || err?.name === 'AbortError') return
        console.error('failed to fetch wallet balance:', err)
        setLoading(false)
        if (cachedBalance === undefined) {
          setUnavailable(false)
          setError(classifyWalletBalanceError(err))
        }
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [sendProtocol, cacheKey])

  return {
    balance,
    loading,
    unavailable,
    error,
    showBalanceSlot: isWallet(wallet)
  }
}

function pickBalanceProtocol (wallet) {
  if (!isWallet(wallet)) return null

  const configuredProtocol = orderedSendProtocols(wallet)[0]
  if (!configuredProtocol) return null

  const walletProtocol = protocols.find(protocol => protocol.name === configuredProtocol.name)
  if (!walletProtocol?.getBalance) return null

  return {
    id: configuredProtocol.id,
    name: configuredProtocol.name,
    config: configuredProtocol.config,
    getBalance: walletProtocol.getBalance
  }
}

async function fetchWalletBalance (protocol, { signal }) {
  return await protocol.getBalance(protocol.config, { signal })
}

export function formatWalletBalanceLoading () {
  try {
    const group = new Intl.NumberFormat(undefined)
      .formatToParts(1000)
      .find(part => part.type === 'group')?.value ?? ','
    return ['L', 'OAD', 'ING'].join(group)
  } catch {
    return 'L,OAD,ING'
  }
}

export function formatWalletBalance ({ amount, currency }) {
  if (currency === 'BTC') {
    return numWithUnits(amount)
  }

  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(amount / 100)
}

export function WalletDeleteObstacle ({ wallet, onClose, onSuccess }) {
  const deleteWallet = useWalletDelete(wallet)
  const toaster = useToast()

  const handleConfirm = async () => {
    try {
      await deleteWallet()
      onClose()
      onSuccess?.()
    } catch (err) {
      console.error('failed to delete wallet:', err)
      toaster.danger('failed to delete wallet')
    }
  }

  return (
    <div className='text-center'>
      <h4 className='mb-3'>Delete wallet</h4>
      <p className='fw-bold'>
        Are you sure you want to delete this wallet?
      </p>
      <ObstacleButtons onClose={onClose} onConfirm={handleConfirm} confirmText='delete' />
    </div>
  )
}
