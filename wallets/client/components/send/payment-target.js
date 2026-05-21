import { Input } from '@/components/form'
import { MiddleEllipsis } from '@/components/copy-chip'
import QrScanner from '@/components/qr-scanner'
import { useToast } from '@/components/toast'
import useDebounceCallback from '@/components/use-debounce-callback'
import { isLightningAddress, lnAddrOptions as fetchLnAddrOptions } from '@/lib/lnurl'
import { bolt11Section, isBolt11PaymentRequest, normalizePaymentTarget, safeDecodeBolt11 } from '@/lib/bolt11'
import styles from '@/styles/wallet.module.css'
import CameraIcon from '@/svgs/camera-line.svg'
import ClipboardIcon from '@/svgs/clipboard-line.svg'
import { useField } from 'formik'
import { useCallback, useEffect, useRef, useState } from 'react'
import classNames from 'classnames'

const DEFAULT_LNADDR_OPTIONS = { min: 1 }

export const PaymentDestination = {
  BOLT11: 'bolt11',
  LN_ADDR: 'lnaddr'
}

export function useDestinationDetection () {
  const [destinationType, setDestinationType] = useState(null)
  const [loadingLnAddrOptions, setLoadingLnAddrOptions] = useState(false)
  const [lnAddrOptions, setLnAddrOptions] = useState(DEFAULT_LNADDR_OPTIONS)
  const [lnAddrError, setLnAddrError] = useState(null)
  const destinationRequestId = useRef(0)

  const loadDestinationOptions = useCallback(async (value) => {
    const requestId = ++destinationRequestId.current
    const destination = normalizePaymentTarget(value)
    setLoadingLnAddrOptions(false)
    setLnAddrError(null)
    if (!destination) {
      setDestinationType(null)
      setLnAddrOptions(DEFAULT_LNADDR_OPTIONS)
      return
    }

    if (isBolt11PaymentRequest(destination)) {
      setDestinationType(PaymentDestination.BOLT11)
      setLnAddrOptions(DEFAULT_LNADDR_OPTIONS)
      return
    }

    if (isLightningAddress(destination)) {
      setDestinationType(PaymentDestination.LN_ADDR)
      setLnAddrOptions(DEFAULT_LNADDR_OPTIONS)
      setLoadingLnAddrOptions(true)
      try {
        const options = await fetchLnAddrOptions(destination)
        if (requestId === destinationRequestId.current) setLnAddrOptions({ ...options, addr: destination })
      } catch (err) {
        console.log('failed to fetch lightning address options:', err)
        if (requestId === destinationRequestId.current) {
          setDestinationType(null)
          setLnAddrOptions(DEFAULT_LNADDR_OPTIONS)
          setLnAddrError(err?.message || 'lightning address check failed')
        }
      } finally {
        if (requestId === destinationRequestId.current) setLoadingLnAddrOptions(false)
      }
      return
    }

    setDestinationType(null)
    setLnAddrOptions(DEFAULT_LNADDR_OPTIONS)
  }, [])

  const onDestinationChange = useDebounceCallback(async (formik, e) => {
    await loadDestinationOptions(e.target.value)
  }, 500, [loadDestinationOptions])

  return { destinationType, loadingLnAddrOptions, lnAddrOptions, lnAddrError, loadDestinationOptions, onDestinationChange }
}

export function DestinationInput ({ loadingLnAddrOptions, lnAddrError, onDestinationChange, loadDestinationOptions, destinationType }) {
  const blurTimeout = useRef()
  const [destinationFocused, setDestinationFocused] = useState(false)
  const [{ value },, helpers] = useField('destination')

  useEffect(() => {
    return () => window.clearTimeout(blurTimeout.current)
  }, [])

  if (destinationType === PaymentDestination.BOLT11 || (destinationType === PaymentDestination.LN_ADDR && !destinationFocused)) {
    const destination = normalizePaymentTarget(value)
    return (
      <DetectedDestinationRow
        destination={destination}
        type={destinationType}
        checking={loadingLnAddrOptions}
        onReplace={() => {
          helpers.setValue('')
          loadDestinationOptions('')
        }}
      />
    )
  }

  return (
    <Input
      label='invoice or lightning address'
      name='destination'
      as='textarea'
      rows={3}
      required
      autoFocus
      className={styles.walletDestinationInput}
      onFocus={() => {
        window.clearTimeout(blurTimeout.current)
        setDestinationFocused(true)
      }}
      onBlur={() => {
        blurTimeout.current = window.setTimeout(() => setDestinationFocused(false), 0)
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return
        const destination = normalizePaymentTarget(e.currentTarget.value)
        if (!isLightningAddress(destination)) return
        e.preventDefault()
        loadDestinationOptions(destination)
        window.clearTimeout(blurTimeout.current)
        setDestinationFocused(false)
        e.currentTarget.blur()
      }}
      onChange={(formik, e) => {
        setDestinationFocused(true)
        onDestinationChange(formik, e)
      }}
      under={
        <>
          <DestinationActions fieldName='destination' onValue={loadDestinationOptions} />
          <div className={classNames(styles.walletLnAddrPending, 'text-muted small line-height-sm')} aria-live='polite'>
            {loadingLnAddrOptions ? 'checking lightning address...' : lnAddrError || '\u00a0'}
          </div>
        </>
      }
    />
  )
}

function DetectedDestinationRow ({ destination, type, checking, onReplace }) {
  const summary = destinationSummary(destination, type, checking)
  return (
    <div className={classNames(styles.surfaceRow, styles.walletDetectedInvoiceRow)}>
      <div className={styles.walletDetectedInvoiceIdentity}>
        <div className={classNames(styles.walletDetectedInvoiceValue, 'font-monospace')} title={destination}>
          <MiddleEllipsis value={summary.title} />
        </div>
        <div className={classNames(styles.walletRowMeta, 'd-flex flex-wrap align-items-center text-muted')}>
          {summary.meta.map((item, index) => (
            <span key={item}>
              {index > 0 && <span className={styles.walletDetectedInvoiceDot}>·</span>}
              {item}
            </span>
          ))}
        </div>
      </div>
      <button type='button' className={styles.textButton} onClick={onReplace}>
        replace
      </button>
    </div>
  )
}

function DestinationActions ({ fieldName, onValue }) {
  const [,, helpers] = useField(fieldName)
  const [scanning, setScanning] = useState(false)
  const [scannerError, setScannerError] = useState(null)
  const toaster = useToast()

  const setDestinationValue = useCallback((rawValue, source) => {
    const value = normalizePaymentTarget(rawValue)
    if (!isBolt11PaymentRequest(value) && !isLightningAddress(value)) {
      toaster.danger(`${source}: not a bolt11 invoice or lightning address`)
      return false
    }
    helpers.setValue(value)
    onValue?.(value)
    return true
  }, [helpers, onValue, toaster])

  const pasteDestination = useCallback(async () => {
    try {
      const value = await navigator.clipboard?.readText()
      if (!value) {
        toaster.danger('paste: clipboard is empty')
        return
      }
      setDestinationValue(value, 'paste')
    } catch (err) {
      console.log(err)
      toaster.danger('paste: clipboard unavailable')
    }
  }, [setDestinationValue, toaster])

  return (
    <>
      <div className={classNames(styles.walletInvoiceActions, 'd-inline-flex align-items-center gap-3 w-fit-content mt-2')}>
        <button
          type='button'
          className={styles.textButton}
          onClick={() => {
            setScannerError(null)
            setScanning(true)
          }}
        >
          <CameraIcon height={18} width={18} />
          scan invoice
        </button>
        <button
          type='button'
          className={styles.textButton}
          onClick={pasteDestination}
        >
          <ClipboardIcon height={18} width={18} />
          paste
        </button>
      </div>
      {scanning && (
        <div className={styles.walletInvoiceScannerOverlay}>
          <div className={styles.walletInvoiceScannerHeader}>
            <button
              type='button'
              className={`modal-btn modal-close ${styles.walletInvoiceScannerClose}`}
              onClick={() => setScanning(false)}
              aria-label='close scanner'
            >
              X
            </button>
          </div>
          <div className={styles.walletInvoiceScannerStage}>
            {scannerError
              ? <div className={styles.walletInvoiceScannerError}>{scannerError}</div>
              : (
                <>
                  <div className={styles.walletInvoiceScannerViewport}>
                    <QrScanner
                      components={{ finder: false }}
                      styles={{
                        container: { width: '100%', height: '100%', aspectRatio: '1 / 1' },
                        video: { width: '100%', height: '100%', objectFit: 'cover' }
                      }}
                      onScan={([{ rawValue }]) => {
                        if (setDestinationValue(rawValue, 'qr scan')) setScanning(false)
                      }}
                      onError={(error) => {
                        if (error instanceof DOMException) {
                          console.log(error)
                          setScannerError('camera unavailable. check browser permissions and try again.')
                        } else {
                          const message = error?.message || error?.toString?.() || 'unknown error'
                          toaster.danger(`qr scan: ${message}`)
                          setScannerError(`qr scan: ${message}`)
                        }
                      }}
                    />
                    <div className={styles.walletInvoiceScannerFrame} aria-hidden />
                  </div>
                  <div className={styles.walletInvoiceScannerHint}>Got a QR in your sights?</div>
                </>)}
          </div>
        </div>
      )}
    </>
  )
}

function destinationSummary (destination, type, checking) {
  if (type === PaymentDestination.LN_ADDR) {
    return {
      title: destination,
      meta: [checking ? 'checking lightning address...' : 'lightning address']
    }
  }

  return invoiceDestinationSummary(destination)
}

function invoiceDestinationSummary (invoice) {
  const decoded = safeDecodeBolt11(invoice)
  const description = bolt11Section(decoded, 'description')?.value
  return {
    title: description || invoice,
    meta: ['bolt11 invoice']
  }
}
