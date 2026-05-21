import { useCallback, useMemo, useState } from 'react'
import classNames from 'classnames'
import styles from '@/styles/wallet.module.css'
import { isTemplate, protocolFormId } from '@/wallets/lib/util'
import { WalletGuide } from '../layout'
import { WalletDeleteObstacle } from '@/wallets/client/components/wallet-balance'
import { useWalletSupport, useSingleFlight } from '@/wallets/client/hooks'
import ArrowUpRight from '@/svgs/arrow-right-up-line.svg'
import ArrowDownLeft from '@/svgs/arrow-left-down-line.svg'
import BackArrow from '@/svgs/arrow-left-line.svg'
import TrashIcon from '@/svgs/delete-bin-line.svg'
import { WalletConfigureFormProvider, useWallet, useWalletFormState, useWalletProtocols, useSaveWallet, hasProtocolConfig, useWalletMethodPicker } from './hooks'
import { CapabilityCard } from './capability-card'
import { useToast } from '@/components/toast'
import { useShowModal } from '@/components/modal'
import { useRouter } from 'next/router'
import { TestStatus, isProtocolReadyToSave, normalizeTestValues, setCapabilityTestStatus, statusBlockerMessage, valuesFingerprint } from './test-status'

export function WalletConfigureForm ({ wallet }) {
  const initial = useMemo(() => wallet.protocols
    .filter(p => !isTemplate(p))
    .reduce((acc, p) => {
      const formId = protocolFormId(p)
      return {
        ...acc,
        [formId]: p
      }
    }, {}), [wallet])

  return (
    <WalletConfigureFormProvider wallet={wallet} initial={initial}>
      <WalletConfigureFormBody />
    </WalletConfigureFormProvider>
  )
}

function WalletConfigureFormBody () {
  const wallet = useWallet()
  const support = useWalletSupport(wallet)
  const sendProtocols = useWalletProtocols(true)
  const receiveProtocols = useWalletProtocols(false)
  const primarySendProtocols = useMemo(() => sendProtocols.filter(p => p.name !== 'WEBLN'), [sendProtocols])
  const fallbackSendProtocols = useMemo(() => sendProtocols.filter(p => p.name === 'WEBLN'), [sendProtocols])
  const sharedMethodNames = useMemo(() => {
    const receiveNames = new Set(receiveProtocols.map(protocol => protocol.name))
    return primarySendProtocols.map(protocol => protocol.name).filter(name => receiveNames.has(name))
  }, [primarySendProtocols, receiveProtocols])
  const {
    connectionMethod,
    preferredReceiveProtocolName,
    forcePreferredProtocol,
    onSharedMethodChange,
    onReceiveMethodChange,
    onNwcLud16Provided
  } = useWalletMethodPicker(sharedMethodNames)
  const [formState, setFormState] = useWalletFormState()
  const [testState, setTestState] = useState({})
  const saveWallet = useSaveWallet()
  const toaster = useToast()
  const router = useRouter()

  const configuredProtocols = useMemo(() => {
    return Object.values(formState).filter(protocol => {
      return protocol?.enabled !== false && hasProtocolConfig(protocol)
    })
  }, [formState])
  const hasConfiguredCapability = useMemo(() => {
    return Object.values(formState).some(hasProtocolConfig)
  }, [formState])
  const hasPendingRemoval = useMemo(() => {
    return !isTemplate(wallet) && wallet.protocols.some(protocol => !hasProtocolConfig(formState[protocolFormId(protocol)]))
  }, [wallet, formState])

  const saveBlocker = useMemo(() => {
    const dirtyTest = Object.values(testState).find(({ status }) => {
      return [TestStatus.NEEDS_TEST, TestStatus.TESTING, TestStatus.FAILED].includes(status)
    })
    if (dirtyTest) return statusBlockerMessage(dirtyTest)

    if (!hasConfiguredCapability && !hasPendingRemoval) {
      return 'configure at least one capability'
    }

    const unready = configuredProtocols.find(protocol => !isProtocolReadyToSave(protocol, testState))
    if (unready) return `test ${unready.send ? 'send' : 'receive'} before saving`

    return null
  }, [configuredProtocols, hasConfiguredCapability, hasPendingRemoval, testState])

  const canSave = !saveBlocker

  const onSaveWalletSubmit = useCallback(async () => {
    if (!canSave) return
    try {
      const walletId = await saveWallet()
      toaster.success('wallet saved')
      router.push(walletId ? `/wallets/${walletId}` : '/wallets')
    } catch (err) {
      console.error(err)
      toaster.danger('failed to save wallet')
    }
  }, [canSave, saveWallet, toaster, router])

  const [onSave, inFlight] = useSingleFlight(onSaveWalletSubmit)

  const onNwcLud16 = useCallback((address) => {
    const protocol = receiveProtocols.find(protocol => protocol.name === 'LN_ADDR')
    if (!protocol || !address) return

    onNwcLud16Provided()
    const testValues = normalizeTestValues(protocol, { enabled: true, address })
    setFormState(protocolFormId(protocol), {
      name: protocol.name,
      send: protocol.send,
      __typename: 'WalletProtocol',
      enabled: true,
      config: { address }
    })
    setCapabilityTestStatus(setTestState, protocolFormId(protocol), {
      status: TestStatus.NEEDS_TEST,
      error: null,
      fingerprint: valuesFingerprint(testValues),
      protocol
    })
  }, [onNwcLud16Provided, receiveProtocols, setFormState])

  return (
    <div className={styles.walletConfigurePage}>
      <main className={styles.walletConfigureMain}>
        <div className={styles.formStack}>
          {support.send && primarySendProtocols.length > 0 && (
            <CapabilityCard
              title='send capability'
              subtitle='wallet payments'
              icon={<ArrowUpRight width={16} height={16} />}
              tone='send'
              protocols={primarySendProtocols}
              preferredProtocolName={connectionMethod}
              onMethodChange={onSharedMethodChange}
              onNwcLud16={onNwcLud16}
              testState={testState}
              setTestState={setTestState}
            />
          )}

          {support.receive && receiveProtocols.length > 0 && (
            <CapabilityCard
              title='receive capability'
              subtitle='invoice creation'
              icon={<ArrowDownLeft width={16} height={16} />}
              tone='receive'
              protocols={receiveProtocols}
              preferredProtocolName={preferredReceiveProtocolName ?? connectionMethod}
              forcePreferredProtocol={forcePreferredProtocol}
              onMethodChange={onReceiveMethodChange}
              testState={testState}
              setTestState={setTestState}
            />
          )}

          {fallbackSendProtocols.map(protocol => (
            <CapabilityCard
              key={protocolFormId(protocol)}
              title='WebLN fallback'
              subtitle='optional browser support'
              protocols={[protocol]}
              tone='fallback'
              optional
              testState={testState}
              setTestState={setTestState}
            />
          ))}
        </div>
        {!isTemplate(wallet) && <WalletConfigureDangerZone wallet={wallet} />}
      </main>

      <aside className={classNames(styles.walletConfigureAside, 'd-flex flex-column gap-3')}>
        <div className={classNames(styles.walletConfigureAsideCard, 'd-flex flex-column')}>
          <p className='text-muted mb-0'>
            Set up this wallet's capabilities, then test them before saving.
          </p>
          <WalletGuide name={wallet.name} />
        </div>
        <div className={classNames(styles.walletConfigureAsideCard, 'd-flex flex-column')}>
          <div className='fw-bold'>save status</div>
          <p className='text-muted mb-0'>
            {canSave ? 'ready to save' : saveBlocker}
          </p>
        </div>
      </aside>

      <div className={styles.walletConfigureSaveBar}>
        <button type='button' className={classNames(styles.textButton, styles.walletFooterBackButton)} onClick={() => router.back()} aria-label='back'>
          <BackArrow className='theme' width={24} height={24} />
          back
        </button>
        {!canSave
          ? <div className={styles.walletConfigureSaveBlocker}>{saveBlocker}</div>
          : (
            <button
              type='button'
              className={classNames('btn btn-primary fw-bold', styles.walletConfigureSaveButton, inFlight && 'pulse')}
              disabled={inFlight}
              onClick={onSave}
            >
              {inFlight ? 'saving wallet...' : 'save wallet'}
            </button>
            )}
      </div>
    </div>
  )
}

function WalletConfigureDangerZone ({ wallet }) {
  const showModal = useShowModal()
  const router = useRouter()

  return (
    <section className={styles.walletConfigureDangerZone}>
      <div>
        <h2 className='m-0 text-danger fs-5'>danger zone</h2>
        <p>Delete this wallet and its saved send/receive configuration.</p>
      </div>
      <button
        type='button'
        className={classNames(styles.textButton, styles.dangerTextButton, styles.deleteWalletButton)}
        onClick={() => showModal(onClose => (
          <WalletDeleteObstacle wallet={wallet} onClose={onClose} onSuccess={() => router.push('/wallets')} />
        ))}
      >
        <TrashIcon width={16} height={16} /> delete wallet
      </button>
    </section>
  )
}
