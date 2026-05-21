import { useState } from 'react'
import { formatSats, msatsToSats, satsToMsats } from '@/lib/format'
import { bolt11Pubkey, bolt11Section, safeDecodeBolt11 } from '@/lib/bolt11'
import { timeLeft, timeSince } from '@/lib/time'
import CopyChip, { Chip } from '@/components/copy-chip'
import Link from 'next/link'
import { nostrZapDetails } from '@/lib/nostr'
import Text from '@/components/text'
import NostrIcon from '@/svgs/nostr.svg'
import styles from './bolt11-info.module.css'

const DEFAULT_CHIP_COUNT = 3

export default function Bolt11Info ({
  bolt11,
  hash,
  preimage,
  description,
  msats,
  expiresAt,
  confirmedAt,
  nostr,
  nostrNote,
  lud18Data,
  comment,
  children
}) {
  const [expanded, setExpanded] = useState(false)
  const details = bolt11Details({ bolt11, hash, preimage, description, msats, expiresAt, confirmedAt, nostr, nostrNote, lud18Data, comment })
  if (!details && !children) return null

  const chips = details?.chips ?? []
  const showMoreToggle = chips.length > DEFAULT_CHIP_COUNT
  const visibleChips = expanded ? chips : chips.slice(0, DEFAULT_CHIP_COUNT)
  const hiddenChipCount = chips.length - DEFAULT_CHIP_COUNT

  return (
    <div className={styles.details}>
      {details?.amount && (
        <div className={styles.amount}>
          <span>{details.amount.amount}</span>
          <span>{details.amount.unit}</span>
        </div>
      )}
      {details?.chips?.length > 0 && (
        <div className={styles.chipRow}>
          {visibleChips.map(chip => <InvoiceDetailChip key={chip.key} chip={chip} />)}
          {showMoreToggle && (
            <Chip onClick={() => setExpanded(expanded => !expanded)} title={expanded ? 'show fewer invoice details' : 'show more invoice details'}>
              {expanded ? 'less' : `more ${hiddenChipCount}`}
            </Chip>
          )}
        </div>
      )}
      {(details?.commentText || details?.nostrZap) && (
        <div className={styles.detailPillRow}>
          {details?.commentText && (
            <ExpandableDetailPill label={`LNURL comment${details.senderLabel ? ` from ${details.senderLabel}` : ''}`}>
              <Text>{details.commentText}</Text>
            </ExpandableDetailPill>
          )}
          {details?.nostrZap && <NostrZapRequest zap={details.nostrZap} />}
        </div>
      )}
      {children}
    </div>
  )
}

export function bolt11InfoPropsFromBolt11 ({
  bolt11,
  hash,
  preimage,
  confirmedPreimage,
  description,
  msats,
  msatsRequested,
  satsRequested,
  expiresAt,
  confirmedAt,
  nostr,
  nostrNote,
  lud18Data,
  comment
} = {}) {
  return {
    bolt11,
    hash,
    preimage: preimage ?? confirmedPreimage,
    description,
    msats: msats ?? msatsRequested ?? (satsRequested != null ? satsToMsats(satsRequested) : undefined),
    expiresAt,
    confirmedAt,
    nostr,
    nostrNote,
    lud18Data,
    comment
  }
}

function InvoiceDetailChip ({ chip }) {
  if (chip.value) {
    return (
      <CopyChip value={chip.value} prefix={chip.prefix} tone={chip.tone}>
        {chip.label}
      </CopyChip>
    )
  }

  return <Chip tone={chip.tone}>{chip.label}</Chip>
}

function ExpandableDetailPill ({ label, children, icon }) {
  const [open, setOpen] = useState(false)
  const className = [
    styles.detailPill,
    open ? styles.detailPillOpen : null
  ].filter(Boolean).join(' ')

  return (
    <div className={className}>
      <button
        type='button'
        className={styles.detailPillButton}
        aria-expanded={open}
        onClick={() => setOpen(open => !open)}
      >
        {icon}
        {label}
      </button>
      <div className={styles.detailPillBody}>
        {children}
      </div>
    </div>
  )
}

function NostrZapRequest ({ zap }) {
  const { npub, content, note } = nostrZapDetails(zap)

  return (
    <ExpandableDetailPill label='Nostr zap request' icon={<NostrIcon width={16} height={16} className='fill-nostr' />}>
      <div className='fw-bold text-nostr small'>
        from{' '}
        <Link className='text-reset text-underline' target='_blank' href={`https://njump.me/${npub}`} rel='noreferrer nofollow noopener'>
          {npub.slice(0, 10)}...
        </Link>
        {note && (
          <>
            {' '}on{' '}
            <Link className='text-reset text-underline' target='_blank' href={`https://njump.me/${note}`} rel='noreferrer nofollow noopener'>
              {note.slice(0, 12)}...
            </Link>
          </>
        )}
      </div>
      {content && <div className='mt-1'><Text>{content}</Text></div>}
    </ExpandableDetailPill>
  )
}

function bolt11Details ({ bolt11, hash, preimage, description, msats, expiresAt, confirmedAt, nostr, nostrNote, lud18Data, comment }) {
  const decoded = safeDecodeBolt11(bolt11)
  const decodedTimestamp = bolt11Section(decoded, 'timestamp')?.value
  const decodedExpiry = bolt11Section(decoded, 'expiry')?.value
  const decodedExpiresAt = decodedTimestamp && decodedExpiry ? new Date((decodedTimestamp + decodedExpiry) * 1000) : null
  const decodedDescription = bolt11Section(decoded, 'description')?.value
  const pubkey = bolt11Pubkey(bolt11, decoded)
  const network = bolt11Section(decoded, 'coin_network')?.letters
  const cltv = bolt11Section(decoded, 'min_final_cltv_expiry')?.value
  const amountMsats = msats ?? bolt11Section(decoded, 'amount')?.value
  const invoiceExpiresAt = expiresAt ? new Date(expiresAt) : decodedExpiresAt
  description ??= decodedDescription
  hash ??= bolt11Section(decoded, 'payment_hash')?.value
  const nostrZap = nostr ?? nostrNote?.note
  const commentText = typeof comment === 'string' ? comment : comment?.comment
  const senderLabel = lud18Data?.name || lud18Data?.identifier || ''
  const paidAt = confirmedAt ? new Date(confirmedAt) : null
  const paidChip = paidAt
    ? { key: 'paid', label: `paid ${timeSince(paidAt)}` }
    : preimage && { key: 'paid', label: 'paid' }

  const chips = [
    description && { key: 'description', label: `for ${description}`, value: description },
    paidChip,
    !paidChip && invoiceExpiresAt && { key: 'expires-relative', label: invoiceRelativeExpiryLabel(invoiceExpiresAt), tone: invoiceExpiresAt <= new Date() ? 'danger' : undefined },
    network && { key: 'network', label: invoiceNetworkLabel(network) },
    pubkey && { key: 'pubkey', prefix: 'invoice pubkey', value: pubkey },
    decodedTimestamp && { key: 'created', label: `created ${timeSince(new Date(decodedTimestamp * 1000))}` },
    ...payerDataChips(lud18Data),
    hash && { key: 'hash', prefix: 'hash', value: hash },
    preimage && { key: 'preimage', prefix: 'preimage', value: preimage },
    bolt11 && { key: 'bolt11', prefix: 'bolt11', value: bolt11 },
    cltv && { key: 'cltv', label: `min cltv ${cltv}` },
    ...routeHintChips(decoded?.route_hints ?? []),
    ...invoiceFeatureLabels(bolt11Section(decoded, 'feature_bits')?.value).map(feature => ({ key: `feature-${feature}`, label: feature }))
  ].filter(Boolean)

  const amount = amountMsats ? msatsToDisplaySats(amountMsats) : null
  if (!amount && chips.length === 0 && !commentText && !nostrZap) return null
  return { amount, chips, commentText, senderLabel, nostrZap }
}

function msatsToDisplaySats (msats) {
  const [amount, unit] = formatSats(msatsToSats(msats)).split(' ')
  return { amount, unit }
}

function invoiceRelativeExpiryLabel (expiresAt) {
  return expiresAt <= new Date() ? `expired ${timeSince(expiresAt)}` : `expires ${timeLeft(expiresAt)}`
}

function invoiceNetworkLabel (network) {
  switch (network) {
    case 'bc': return 'mainnet'
    case 'tb': return 'testnet'
    case 'bcrt': return 'regtest'
    case 'tbs': return 'signet'
    default: return network
  }
}

function routeHintChips (routeHints) {
  return routeHints.flatMap((route, index) => {
    const firstHop = route[0]
    if (!firstHop) return []
    const feeParts = [
      firstHop.fee_base_msat ? `${firstHop.fee_base_msat}msat base` : null,
      firstHop.fee_proportional_millionths ? `${firstHop.fee_proportional_millionths}ppm` : null
    ].filter(Boolean)
    const details = [
      feeParts.length > 0 ? feeParts.join(' + ') : null,
      firstHop.cltv_expiry_delta ? `cltv ${firstHop.cltv_expiry_delta}` : null
    ].filter(Boolean)

    return [
      { key: `route-${index}`, label: `route hint ${index + 1} ${route.length} ${route.length === 1 ? 'hop' : 'hops'}` },
      { key: `route-hop-${index}`, prefix: 'via', value: firstHop.pubkey },
      details.length > 0 && { key: `route-fee-${index}`, label: details.join(', ') }
    ].filter(Boolean)
  })
}

function payerDataChips (payerData) {
  if (!payerData) return []
  return [
    payerData.name && { key: 'payer-name', label: `name ${payerData.name}`, value: payerData.name },
    payerData.identifier && { key: 'payer-identifier', label: payerData.identifier, value: payerData.identifier },
    payerData.email && { key: 'payer-email', label: payerData.email, value: payerData.email },
    payerData.pubkey && { key: 'payer-pubkey', prefix: 'payer pubkey', value: payerData.pubkey }
  ].filter(Boolean)
}

function invoiceFeatureLabels (featureBits = {}) {
  const known = Object.entries(featureBits)
    .filter(([key, value]) => key !== 'word_length' && key !== 'extra_bits' && activeFeatureStatus(value))
    .map(([key, value]) => `${featureLabel(key)} ${activeFeatureStatus(value)}`)
  const unknownCount = featureBits.extra_bits?.bits?.filter(Boolean).length ?? 0
  if (featureBits.extra_bits?.has_required) return [...known, 'unknown required feature']
  if (unknownCount > 0) return [...known, `${unknownCount} unknown ${unknownCount === 1 ? 'feature bit' : 'feature bits'}`]
  return known
}

function activeFeatureStatus (value) {
  if (value === 'required' || value?.required) return 'required'
  if (value === 'supported' || value?.supported) return 'supported'
  return null
}

function featureLabel (feature) {
  switch (feature) {
    case 'option_data_loss_protect': return 'data loss protect'
    case 'initial_routing_sync': return 'initial routing sync'
    case 'option_upfront_shutdown_script': return 'upfront shutdown'
    case 'gossip_queries': return 'gossip queries'
    case 'var_onion_optin': return 'tlv onion'
    case 'gossip_queries_ex': return 'gossip queries ex'
    case 'option_static_remotekey': return 'static remote key'
    case 'payment_secret': return 'payment secret'
    case 'basic_mpp': return 'mpp'
    case 'option_support_large_channel': return 'large channel'
    default: return feature.replace(/^option_/, '').replaceAll('_', ' ')
  }
}
