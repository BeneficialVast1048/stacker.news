import { useCallback } from 'react'
import { useRouter } from 'next/router'
import { useMutation } from '@apollo/client/react'
import { useMe } from '@/components/me'
import { useToast } from '@/components/toast'
import { CREATE_WITHDRAWL, SEND_TO_LNADDR } from '@/fragments/withdrawal'
import { assertBolt11Msats, bolt11Msats, bolt11Section, isBolt11PaymentRequest, normalizePaymentTarget, safeDecodeBolt11, toBolt11Payment } from '@/lib/bolt11'
import { fetchLnAddrInvoice, isLightningAddress } from '@/lib/lnurl'
import { sendWalletPayment } from '@/wallets/client/hooks'
import { protocolSendPayment } from '@/wallets/client/protocols'
import { msatsAmountText, satsAmountText } from './amount-text'
import { invalidateWalletBalanceCache } from '@/wallets/client/components/wallet-balance'

function sendOptions (values, supportsMaxFee) {
  return supportsMaxFee ? { maxFee: Number(values.maxFee) } : {}
}

export function useSendSubmit ({ rewardSats, protocol, supportsMaxFee, lnAddrOptions, logger, onSent }) {
  const { me } = useMe()
  const router = useRouter()
  const toaster = useToast()
  const [createWithdrawl] = useMutation(CREATE_WITHDRAWL)
  const [sendToLnAddr] = useMutation(SEND_TO_LNADDR)

  return useCallback(async ({ destination, ...values }) => {
    const target = normalizePaymentTarget(destination)
    if (isBolt11PaymentRequest(target)) {
      const msats = bolt11Msats(target)
      if (msats == null) {
        throw new Error('invoice must specify an amount')
      }

      if (rewardSats) {
        const { data } = await createWithdrawl({ variables: { invoice: target.toLowerCase(), maxFee: Number(values.maxFee) } })
        router.push(`/transactions/${data.createWithdrawl.id}`)
        return
      }

      const bolt11 = target.toLowerCase()
      const amountText = msatsAmountText(msats)
      await sendExternalPayment({ protocol, bolt11, values, supportsMaxFee, logger, amountText })
      toaster.success('payment sent')
      const description = bolt11Section(safeDecodeBolt11(bolt11), 'description')?.value?.trim()
      onSent({ sats: Number(msats / 1000n), to: description || `${bolt11.slice(0, 14)}…${bolt11.slice(-8)}` })
      return
    }

    if (isLightningAddress(target)) {
      if (rewardSats) {
        const { data } = await sendToLnAddr({
          variables: {
            addr: target,
            ...values,
            amount: Number(values.amount),
            maxFee: Number(values.maxFee)
          }
        })
        router.push(`/transactions/${data.sendToLnAddr.id}`)
        return
      }

      const { pr: bolt11 } = await fetchLnAddrInvoice({
        addr: target,
        ...values,
        amount: Number(values.amount),
        maxFee: Number(values.maxFee)
      }, { me, options: lnAddrOptions, validateInvoice: assertBolt11Msats })
      const amountText = satsAmountText(values.amount) ?? target
      await sendExternalPayment({ protocol, bolt11, values, supportsMaxFee, logger, amountText })
      toaster.success('payment sent')
      onSent({ sats: Number(values.amount), to: target })
      return
    }

    throw new Error('enter a bolt11 invoice or lightning address')
  }, [createWithdrawl, lnAddrOptions, logger, me, onSent, protocol, rewardSats, router, sendToLnAddr, supportsMaxFee, toaster])
}

async function sendExternalPayment ({ protocol, bolt11, values, supportsMaxFee, logger, amountText }) {
  try {
    await sendWalletPayment(protocol, toBolt11Payment(bolt11), logger, {
      ...sendOptions(values, supportsMaxFee),
      amountText,
      sendPayment: (bolt11, config, opts) => protocolSendPayment(protocol, bolt11, config, opts)
    })
    invalidateWalletBalanceCache(protocol)
  } catch (err) {
    logger.error(`payment failed: ${err?.message ?? err?.toString?.() ?? 'unknown error'}`)
    throw err
  }
}
