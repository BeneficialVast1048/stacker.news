import Link from 'next/link'
import { useRouter } from 'next/router'
import { Button, InputGroup } from 'react-bootstrap'
import classNames from 'classnames'
import { Form, Input, SubmitButton } from '@/components/form'
import { useShowModal } from '@/components/modal'
import { useAnimation } from '@/components/animation'
import usePayInMutation from '@/components/payIn/hooks/use-pay-in-mutation'
import PyramidButton from '@/components/pyramid-button'
import { amountSchema } from '@/lib/validate'
import { BUY_CREDITS } from '@/fragments/payIn'
import { useWalletCapabilities } from '@/wallets/client/hooks'
import styles from '@/styles/wallet.module.css'
import { COWBOY_CREDITS_KEY } from '@/wallets/lib/routes'

export function WalletActions ({ entry }) {
  if (entry.kind === 'internal') {
    if (entry.key === COWBOY_CREDITS_KEY) {
      return (
        <div className={styles.walletActions}>
          <BuyCreditsAction />
        </div>
      )
    }

    return (
      <div className={styles.walletActions}>
        <WalletPyramidAction href='/wallets/reward-sats/send' label='send' tone='send' singleAction />
      </div>
    )
  }

  return <ExternalWalletActions wallet={entry.wallet} />
}

function ExternalWalletActions ({ wallet }) {
  const { canReceive, canSend, hasConfiguredProtocols, receiveProtocol, sendProtocol } = useWalletCapabilities(wallet)
  const actionCount = Number(Boolean(receiveProtocol)) + Number(Boolean(sendProtocol))
  const singleAction = actionCount === 1
  const hasEnabledProtocol = Boolean(receiveProtocol || sendProtocol)

  if (!hasEnabledProtocol && hasConfiguredProtocols) {
    return (
      <div className={classNames(styles.walletActions, styles.walletActionsCompact)}>
        <Link href={`/wallets/${wallet.id}/configure`} className={styles.textButton}>configure</Link>
      </div>
    )
  }

  return (
    <div className={styles.walletActions}>
      {receiveProtocol && <WalletPyramidAction href={`/wallets/${wallet.id}/receive`} label='RECV' ariaLabel='receive' tone='receive' disabled={!canReceive} singleAction={singleAction} />}
      {sendProtocol && <WalletPyramidAction href={`/wallets/${wallet.id}/send`} label='send' tone='send' disabled={!canSend} singleAction={singleAction} />}
      {!receiveProtocol && !sendProtocol && <Button as={Link} href={`/wallets/${wallet.id}/configure`} variant='outline-secondary' className={styles.walletActionButton}>configure</Button>}
    </div>
  )
}

function WalletPyramidAction ({ href, label, ariaLabel, tone, disabled, singleAction, onClick }) {
  const router = useRouter()
  const direction = tone === 'send' ? 'out' : 'in'

  return (
    <PyramidButton
      className={styles.walletActionButton}
      label={label}
      ariaLabel={ariaLabel ?? label}
      aspect={2.8}
      layers={singleAction ? 5 : 3}
      innerWidthScale={singleAction ? 1.55 : 1}
      radius={8}
      fontSize={singleAction ? 20 : 14}
      pad={18}
      direction={direction}
      disabled={disabled}
      onClick={() => {
        if (href) return router.push(href)
        onClick?.()
      }}
    />
  )
}

function BuyCreditsAction () {
  const showModal = useShowModal()
  const animate = useAnimation()
  const [buyCredits] = usePayInMutation(BUY_CREDITS)

  return (
    <WalletPyramidAction
      label='buy'
      tone='buy'
      singleAction
      onClick={() => showModal(onClose => (
        <Form
          initial={{ amount: 10000 }}
          schema={amountSchema}
          onSubmit={async ({ amount }) => {
            const { error } = await buyCredits({
              variables: {
                credits: Number(amount)
              },
              onCompleted: () => {
                animate()
              }
            })
            onClose()
            if (error) throw error
          }}
        >
          <Input
            label='amount'
            name='amount'
            type='number'
            required
            autoFocus
            append={<InputGroup.Text className='text-monospace'>sats</InputGroup.Text>}
          />
          <div className='d-flex'>
            <SubmitButton variant='secondary' className='ms-auto mt-1 px-4'>buy</SubmitButton>
          </div>
        </Form>
      ))}
    />
  )
}
