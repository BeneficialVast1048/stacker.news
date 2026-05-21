import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Form, SubmitButton } from '@/components/form'
import Bolt11Info from '@/components/payIn/bolt11-info'
import { satsToMsats } from '@/lib/format'
import { bolt11Msats, isBolt11PaymentRequest, normalizePaymentTarget } from '@/lib/bolt11'
import { isLightningAddress } from '@/lib/lnurl'
import { boolean, mixed, number, object, string } from '@/lib/yup'
import { useWalletLogger } from '@/wallets/client/hooks/logger'
import styles from '@/styles/wallet.module.css'
import classNames from 'classnames'
import { FormikConsumer, useFormikContext } from 'formik'
import { DestinationInput, PaymentDestination, useDestinationDetection } from './payment-target'
import { LightningAddressFields } from './lightning-address-fields'
import { MaxFeeField } from './max-fee-field'
import { sendAmountText } from './amount-text'
import { useSendSubmit } from './send-submit'
import BackArrow from '@/svgs/arrow-left-line.svg'

const MAX_FEE = 10

export function SendForm ({ source, wallet, protocol, availableSats }) {
  const [sent, setSent] = useState(null)
  const rewardSats = source === 'reward-sats'
  const { destinationType, loadingLnAddrOptions, lnAddrOptions, lnAddrError, loadDestinationOptions, onDestinationChange } = useDestinationDetection()
  const supportsMaxFee = rewardSats || protocol?.maxFee
  const showMaxFee = supportsMaxFee && [PaymentDestination.BOLT11, PaymentDestination.LN_ADDR].includes(destinationType)
  const logger = useWalletLogger(protocol)
  const onSubmit = useSendSubmit({
    rewardSats,
    protocol,
    supportsMaxFee,
    lnAddrOptions,
    logger,
    onSent: setSent
  })

  const schema = useMemo(() => sendFormSchema({ rewardSats, supportsMaxFee, destinationType, loadingLnAddrOptions, lnAddrOptions, availableSats }), [rewardSats, supportsMaxFee, destinationType, loadingLnAddrOptions, lnAddrOptions, availableSats])

  if (sent && wallet) {
    return (
      <div className={`d-flex flex-column flex-fill ${styles.walletActionSuccess}`}>
        <div className={classNames(styles.walletSentBlock, 'd-flex flex-column align-items-center mw-100')}>
          <div className={classNames(styles.walletSentSummary, 'd-flex flex-column align-items-center mw-100')}>
            <div className={classNames(styles.walletSentLabel, 'text-muted')}>sent</div>
            <div className={classNames(styles.walletSentAmount, 'd-flex align-items-end')}>
              {new Intl.NumberFormat().format(sent.sats)}
              <span className={classNames(styles.walletSentAmountUnit, 'text-muted')}>sats</span>
            </div>
            <div className={classNames(styles.walletSentTo, 'text-muted text-center')}>
              to <span className={styles.walletSentDest} title={sent.to}>{sent.to}</span>
            </div>
          </div>
          <Link href={`/wallets/${wallet.id}`} className='btn btn-secondary'>
            back to wallet
          </Link>
        </div>
      </div>
    )
  }

  return (
    <Form
      initial={{
        destination: '',
        amount: 1,
        maxFee: MAX_FEE,
        comment: '',
        identifier: false,
        name: '',
        email: ''
      }}
      schema={schema}
      onSubmit={onSubmit}
    >
      <div className={classNames(styles.walletActionFields, 'd-flex flex-column')}>
        <DestinationInput
          loadingLnAddrOptions={loadingLnAddrOptions}
          lnAddrError={lnAddrError}
          destinationType={destinationType}
          onDestinationChange={onDestinationChange}
          loadDestinationOptions={loadDestinationOptions}
        />
        {destinationType === PaymentDestination.LN_ADDR
          ? (
            <LightningAddressFields options={lnAddrOptions} maxFee={showMaxFee && <MaxFeeField />} />
            )
          : (
            <>
              {destinationType === PaymentDestination.BOLT11 && (
                <FormikConsumer>
                  {({ values }) => <Bolt11Info bolt11={normalizePaymentTarget(values.destination)} />}
                </FormikConsumer>
              )}
              {showMaxFee && <MaxFeeField />}
            </>
            )}
      </div>
      <div className={styles.walletActionFooter}>
        <Link href={source === 'reward-sats' ? '/wallets/reward-sats' : `/wallets/${wallet.id}`} className={classNames(styles.textButton, styles.walletFooterBackButton)} aria-label='back'>
          <BackArrow className='theme' width={24} height={24} />
          back
        </Link>
        <WalletSendSubmitButton destinationType={destinationType} loadingLnAddrOptions={loadingLnAddrOptions} />
      </div>
    </Form>
  )
}

function WalletSendSubmitButton ({ destinationType, loadingLnAddrOptions }) {
  const { values } = useFormikContext()
  const appendText = sendAmountText(values, destinationType)

  return (
    <SubmitButton variant='primary' className={styles.walletActionSubmit} appendText={appendText} disabled={loadingLnAddrOptions}>
      send
    </SubmitButton>
  )
}

function sendFormSchema ({ rewardSats, supportsMaxFee, destinationType, loadingLnAddrOptions, lnAddrOptions, availableSats }) {
  const amount = destinationType === PaymentDestination.LN_ADDR
    ? number()
      .integer('must be an integer')
      .positive('must be positive')
      .min(lnAddrOptions.min || 1, `must be at least ${lnAddrOptions.min || 1}`)
      .test('lnaddr-max', `must be at most ${lnAddrOptions.max}`, value => {
        if (!lnAddrOptions.max || value == null) return true
        return value <= lnAddrOptions.max
      })
      .test('reward-sats-balance', 'amount exceeds available reward sats', function (value) {
        if (!rewardSats || value == null) return true
        const maxFee = Number(this.parent.maxFee) || 0
        return value <= availableSats - maxFee
      })
    : mixed()

  return object({
    destination: string()
      .required('required')
      .test('bolt11-amount', 'invoice must specify an amount', value => {
        const target = normalizePaymentTarget(value)
        if (!isBolt11PaymentRequest(target)) return true
        return bolt11Msats(target) != null
      })
      .test('lnaddr-ready', 'wait for lightning address check', value => {
        const target = normalizePaymentTarget(value)
        if (!isLightningAddress(target)) return true
        if (destinationType !== PaymentDestination.LN_ADDR || loadingLnAddrOptions) return false
        return lnAddrOptions.addr === target
      })
      .test('bolt11-balance', 'invoice amount exceeds available reward sats', function (value) {
        if (!rewardSats) return true
        const target = normalizePaymentTarget(value)
        if (!isBolt11PaymentRequest(target)) return true
        const msats = bolt11Msats(target)
        const maxFee = Number(this.parent.maxFee) || 0
        return msats == null || msats <= satsToMsats(availableSats - maxFee)
      }),
    amount,
    maxFee: number()
      .integer('must be an integer')
      .min(0, 'must be at least 0')
      .test('required-for-max-fee', 'required', value => !supportsMaxFee || value != null),
    comment: lnAddrOptions.commentAllowed
      ? string().max(lnAddrOptions.commentAllowed, `must be at most ${lnAddrOptions.commentAllowed} characters`)
      : string(),
    identifier: lnAddrOptions.payerData?.identifier?.mandatory ? boolean().oneOf([true], 'required') : boolean(),
    name: lnAddrOptions.payerData?.name?.mandatory ? string().required('required') : string(),
    email: (lnAddrOptions.payerData?.email?.mandatory ? string().required('required') : string()).email('bad email address')
  })
}
