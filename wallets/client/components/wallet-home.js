import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { Offcanvas } from 'react-bootstrap'
import classNames from 'classnames'
import { useSetWalletPriorities, useTemplates, useWallets } from '@/wallets/client/hooks'
import { WalletShell, WalletRouteGate } from '@/wallets/client/components'
import styles from '@/styles/wallet.module.css'
import CaretDown from '@/svgs/arrow-down-s-fill.svg'
import { walletDisplayName } from '@/wallets/lib/util'
import {
  ADD_WALLET_KEY,
  COWBOY_CREDITS_KEY,
  REWARD_SATS_KEY,
  WALLET_DETAIL_TABS,
  walletKey,
  walletRoute,
  walletSelectionKey
} from '@/wallets/lib/routes'
import { AddWalletPanel } from './home/add-wallet'
import { WalletActions } from './home/actions'
import { ExternalWalletBalance, InternalWalletBalance } from './home/balance'
import { WalletEntryIcon, WalletEntryList, WalletEntryRow } from './home/entries'

export function WalletHome ({ routeWalletId }) {
  const wallets = useWallets()
  const templates = useTemplates()
  const setWalletPriorities = useSetWalletPriorities()
  const router = useRouter()
  const [showSwitcher, setShowSwitcher] = useState(false)
  const [showDetails, setShowDetails] = useState(false)
  const [ordering, setOrdering] = useState(false)
  const [walletBalances, setWalletBalances] = useState({})
  const walletsRequired = ![REWARD_SATS_KEY, COWBOY_CREDITS_KEY].includes(routeWalletId)

  const entries = useMemo(() => [
    { kind: 'internal', key: REWARD_SATS_KEY, name: 'reward sats' },
    { kind: 'internal', key: COWBOY_CREDITS_KEY, name: 'cowboy credits' },
    ...wallets.map(wallet => ({ kind: 'external', key: walletKey(wallet), name: walletDisplayName(wallet.name), wallet })),
    { kind: 'add', key: ADD_WALLET_KEY, name: 'add wallet' }
  ], [wallets])

  const defaultKey = wallets[0] ? walletKey(wallets[0]) : REWARD_SATS_KEY
  const routeKey = walletSelectionKey(routeWalletId)
  const routeEntry = routeKey ? entries.find(entry => entry.key === routeKey) : null
  const selectedEntry = routeEntry ?? entries.find(entry => entry.key === defaultKey)

  useEffect(() => {
    if (!router.isReady || routeWalletId || !selectedEntry) return
    router.replace(walletRoute(selectedEntry), undefined, { shallow: true })
  }, [routeWalletId, router, selectedEntry])

  const handleSelect = useCallback((key, { navigate = true } = {}) => {
    setShowSwitcher(false)
    if (!navigate) return

    const entry = entries.find(entry => entry.key === key)
    if (!entry) return
    if (entry.kind === 'add') {
      router.push(walletRoute(entry))
    } else {
      router.replace(walletRoute(entry), undefined, { shallow: true })
    }
  }, [entries, router])

  const handleWalletReorder = useCallback(async (reorderedWallets) => {
    await setWalletPriorities(reorderedWallets)
  }, [setWalletPriorities])

  const handleExternalBalance = useCallback((walletId, state) => {
    setWalletBalances(balances => ({ ...balances, [walletId]: state }))
  }, [])

  const selectedBalance = selectedEntry?.kind === 'external' ? walletBalances[selectedEntry.wallet.id] : null

  return (
    <WalletRouteGate walletsRequired={walletsRequired}>
      <WalletShell
        mobileHeader={selectedEntry && (
          <div className='d-flex flex-column gap-2'>
            {selectedEntry.kind === 'add'
              ? null
              : (
                <>
                  <button className={classNames(styles.surfaceRow, styles.mobileWalletSelector, selectedEntry.kind === 'external' && styles.externalWalletRow)} onClick={() => setShowSwitcher(true)}>
                    <WalletEntryRow entry={selectedEntry} />
                    <CaretDown width={18} height={18} className={styles.mobileWalletCaret} />
                  </button>
                  <button className={classNames(styles.textButton, 'ms-auto')} onClick={() => setShowDetails(true)}>details</button>
                </>
                )}
          </div>
        )}
      >
        <aside className={classNames(styles.walletSidebar, 'd-flex flex-column gap-3')}>
          <h2 className={styles.sidebarTitle}>wallets</h2>
          <WalletEntryList entries={entries} wallets={wallets} selectedKey={selectedEntry?.key} onSelect={handleSelect} ordering={ordering} onReorder={handleWalletReorder} onExternalBalance={handleExternalBalance} />
          {wallets.length > 1 && (
            <button className={styles.textButton} onClick={() => setOrdering(ordering => !ordering)}>
              {ordering ? 'done ordering' : 'edit order'}
            </button>
          )}
          {ordering && <p className={styles.orderHint}>drag external wallets to change wallet priority</p>}
        </aside>

        <main className={styles.walletMain}>
          <SelectedWalletPanel
            entry={selectedEntry}
            templates={templates}
            walletBalance={selectedBalance}
          />
        </main>

        <WalletBottomSheet show={showSwitcher} onHide={() => setShowSwitcher(false)} title='switch wallet'>
          <WalletEntryList entries={entries} wallets={wallets} selectedKey={selectedEntry?.key} onSelect={handleSelect} variant='mobileList' ordering={ordering} onReorder={handleWalletReorder} onExternalBalance={handleExternalBalance} />
          {wallets.length > 1 && (
            <button
              className={classNames(styles.textButton, 'mt-3')}
              onClick={() => {
                setOrdering(ordering => !ordering)
              }}
            >{ordering ? 'done ordering' : 'edit order'}
            </button>
          )}
          {ordering && <p className={classNames(styles.orderHint, 'mt-2')}>drag external wallets to change wallet priority</p>}
        </WalletBottomSheet>

        <WalletBottomSheet show={showDetails} onHide={() => setShowDetails(false)} title='details'>
          <WalletDetailsList entry={selectedEntry} onSelect={() => setShowDetails(false)} />
        </WalletBottomSheet>
      </WalletShell>
    </WalletRouteGate>
  )
}

function WalletBottomSheet ({ show, onHide, title, children }) {
  return (
    <Offcanvas className={styles.walletSheet} show={show} onHide={onHide} placement='bottom'>
      <Offcanvas.Header closeButton>
        <Offcanvas.Title>{title}</Offcanvas.Title>
      </Offcanvas.Header>
      <Offcanvas.Body>
        {children}
      </Offcanvas.Body>
    </Offcanvas>
  )
}

function SelectedWalletPanel ({ entry, templates, walletBalance }) {
  if (!entry) return null
  if (entry.kind === 'add') return <AddWalletPanel templates={templates} />

  return (
    <div className={classNames(styles.selectedWalletPanel, 'd-flex flex-column align-items-center')}>
      <div className={classNames(styles.selectedWalletHeader, 'd-flex align-items-start justify-content-between gap-4')}>
        <div className={classNames(styles.selectedWalletIdentity, 'd-inline-flex align-items-center text-body fw-bold')}>
          <WalletEntryIcon entry={entry} />
          {entry.kind !== 'external' && <span>{entry.name}</span>}
        </div>
        {entry.kind === 'external' && (
          <nav className='d-none d-md-flex justify-content-end gap-4'>
            {WALLET_DETAIL_TABS.map(tab => (
              <Link key={tab} href={`/wallets/${entry.wallet.id}/${tab}`} className={styles.textButton}>{tab}</Link>
            ))}
          </nav>
        )}
      </div>
      {entry.kind === 'external' ? <ExternalWalletBalance walletBalance={walletBalance} /> : <InternalWalletBalance entry={entry} />}
      <WalletActions entry={entry} />
    </div>
  )
}

function WalletDetailsList ({ entry, onSelect }) {
  if (!entry || entry.kind === 'add') return null

  const items = entry.kind === 'external'
    ? WALLET_DETAIL_TABS.map(tab => ({ key: tab, href: `/wallets/${entry.wallet.id}/${tab}`, label: tab }))
    : [{ key: 'settings', href: '/settings/wallets', label: 'settings' }]

  return (
    <div className={styles.stackSection}>
      {items.map(item => (
        <Link key={item.key} href={item.href} className={classNames(styles.surfaceRow, styles.surfaceRowHover, 'd-flex align-items-center fw-bold')} onClick={onSelect}>
          {item.label}
        </Link>
      ))}
    </div>
  )
}
