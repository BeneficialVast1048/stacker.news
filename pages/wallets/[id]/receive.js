import { getGetServerSideProps } from '@/api/ssrApollo'
import { Form, Input, SubmitButton } from '@/components/form'
import Qr from '@/components/qr'
import { utf8ByteLength, walletInvoiceSchema } from '@/lib/validate'
import { numWithUnits } from '@/lib/format'
import { bolt11QrTransform } from '@/lib/bolt11'
import { CREATE_WALLET_INVOICE } from '@/wallets/client/fragments'
import { WalletActionShell, WalletErrorShell, WalletLoadingShell, WalletRouteGate } from '@/wallets/client/components'
import { useRouteWallet, useWalletCapabilities } from '@/wallets/client/hooks'
import { MAX_INVOICE_DESCRIPTION_LENGTH, MAX_WALLET_INVOICE_SATS } from '@/lib/constants'
import styles from '@/styles/wallet.module.css'
import classNames from 'classnames'
import { useMutation } from '@apollo/client/react'
import { InputGroup } from 'react-bootstrap'
import Link from 'next/link'
import { useState } from 'react'
import { FormikConsumer } from 'formik'
import BackArrow from '@/svgs/arrow-left-line.svg'

export const getServerSideProps = getGetServerSideProps({ authRequired: true })

export default function WalletReceivePage () {
  const { wallet, ready } = useRouteWallet()

  return (
    <WalletRouteGate>
      {!ready
        ? <WalletLoadingShell />
        : !wallet
            ? <WalletErrorShell title='wallet not found' message='this wallet could not be found' />
            : <WalletReceive wallet={wallet} />}
    </WalletRouteGate>
  )
}

function WalletReceive ({ wallet }) {
  const { canReceive } = useWalletCapabilities(wallet)
  const [invoice, setInvoice] = useState()
  const [createWalletInvoice] = useMutation(CREATE_WALLET_INVOICE)

  if (!canReceive) {
    return (
      <WalletActionShell wallet={wallet} title='receive'>
        <div className='text-muted text-center'>
          This wallet cannot receive right now. Check this wallet's configure page and logs.
        </div>
      </WalletActionShell>
    )
  }

  return (
    <WalletActionShell wallet={wallet} title='receive'>
      <Form
        style={{ display: invoice ? 'none' : undefined }}
        initial={{
          amount: 10000,
          description: ''
        }}
        schema={walletInvoiceSchema}
        onSubmit={async ({ amount, description }) => {
          const { data } = await createWalletInvoice({
            variables: {
              walletId: wallet.id,
              amount: Number(amount),
              description: description || undefined
            }
          })
          setInvoice({ ...data.createWalletInvoice, sats: Number(amount) })
        }}
      >
        <div className={classNames(styles.walletActionFields, 'd-flex flex-column')}>
          <Input
            label='amount'
            name='amount'
            type='number'
            step={10}
            max={MAX_WALLET_INVOICE_SATS}
            required
            autoFocus
            append={<InputGroup.Text className='text-monospace'>sats</InputGroup.Text>}
          />
          <FormikConsumer>
            {({ values }) => {
              const bytes = utf8ByteLength(values.description)
              const remaining = MAX_INVOICE_DESCRIPTION_LENGTH - bytes
              return (
                <Input
                  label='memo'
                  name='description'
                  as='textarea'
                  rows={3}
                  hint={
                    <span className={remaining < 0 ? 'text-danger' : 'text-muted'}>
                      {remaining < 0
                        ? 'description is too long'
                        : `${remaining} memo space remaining`}
                    </span>
                  }
                />
              )
            }}
          </FormikConsumer>
        </div>
        <div className={styles.walletActionFooter}>
          <Link href={`/wallets/${wallet.id}`} className={classNames(styles.textButton, styles.walletFooterBackButton)} aria-label='back'>
            <BackArrow className='theme' width={24} height={24} />
            back
          </Link>
          <SubmitButton variant='primary' className={styles.walletActionSubmit}>
            make invoice
          </SubmitButton>
        </div>
      </Form>
      {invoice && (
        <div className={classNames(styles.walletActionResult, 'd-flex flex-column align-items-center gap-3')}>
          <Qr
            value={invoice.bolt11}
            qrTransform={bolt11QrTransform}
            description={numWithUnits(invoice.sats, { abbreviate: false })}
          />
        </div>
      )}
    </WalletActionShell>
  )
}
