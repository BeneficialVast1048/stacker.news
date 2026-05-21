import classNames from 'classnames'
import styles from '@/styles/wallet.module.css'
import CheckCircle from '@/svgs/checkbox-circle-fill.svg'
import { isTemplate, protocolDisplayName, protocolFormId, protocolLogName, walletLud16Domain } from '@/wallets/lib/util'
import { hasProtocolConfig } from './hooks'

export const TestStatus = {
  SAVED: 'saved',
  TESTED: 'tested',
  NEEDS_TEST: 'needs_test',
  TESTING: 'testing',
  FAILED: 'failed',
  NOT_SET: 'not_set'
}

const TEST_STATUS_PRESENTATION = {
  [TestStatus.SAVED]: { label: 'saved', className: styles.testedCapabilityStatus, icon: true },
  [TestStatus.TESTED]: { label: 'tested', className: styles.testedCapabilityStatus, icon: true },
  [TestStatus.TESTING]: { label: 'testing', className: styles.testingCapabilityStatus },
  [TestStatus.NEEDS_TEST]: { label: 'needs test', className: styles.testingCapabilityStatus },
  [TestStatus.FAILED]: { label: 'failed', className: styles.errorCapabilityStatus },
  [TestStatus.NOT_SET]: { label: 'not set' }
}

export function CapabilityStatus ({ status }) {
  const presentation = TEST_STATUS_PRESENTATION[status] ?? TEST_STATUS_PRESENTATION[TestStatus.NOT_SET]
  return (
    <span className={classNames(styles.capabilityStatus, 'd-inline-flex align-items-center gap-1 flex-shrink-0 fw-bold line-height-1', presentation.className)}>
      {presentation.icon && <CheckCircle width={14} height={14} />}
      {presentation.label}
    </span>
  )
}

export function getCapabilityStatus (protocol, test) {
  if (test?.status) return test.status
  if (isSavedProtocol(protocol) && protocol.enabled !== false && hasProtocolConfig(protocol)) return TestStatus.SAVED
  if (protocol?.enabled !== false && hasProtocolConfig(protocol)) return TestStatus.TESTED
  return TestStatus.NOT_SET
}

export function getNextTestStatus ({ current, configured, fingerprint, hasValues, saved, savedFingerprint, disabled }) {
  if (current?.status === TestStatus.TESTING) return null
  if (current?.status === TestStatus.FAILED && current.fingerprint === fingerprint) return null

  if (!hasValues) {
    if (!current || current.status === TestStatus.NOT_SET) return null
    return TestStatus.NOT_SET
  }

  if (disabled) {
    if (current?.status === TestStatus.SAVED && current.fingerprint === fingerprint) return null
    return TestStatus.SAVED
  }

  if (saved && fingerprint === savedFingerprint) {
    if (current?.status === TestStatus.SAVED && current.fingerprint === fingerprint) return null
    return TestStatus.SAVED
  }

  if (!current) return TestStatus.NEEDS_TEST
  if (current.status === TestStatus.TESTED && current.fingerprint === fingerprint) return null
  if (current.status === TestStatus.NEEDS_TEST && current.fingerprint === fingerprint) return null
  return TestStatus.NEEDS_TEST
}

export function isSavedProtocol (protocol) {
  return !!protocol?.id && !!protocol?.__typename && !isTemplate(protocol)
}

export function isProtocolReadyToSave (protocol, testState) {
  const status = getCapabilityStatus(protocol, testState[protocolFormId(protocol)])
  return [TestStatus.SAVED, TestStatus.TESTED].includes(status)
}

export function setCapabilityTestStatus (setTestState, formId, patch) {
  setTestState(prev => ({
    ...prev,
    [formId]: {
      ...prev[formId],
      ...patch
    }
  }))
}

export function statusBlockerMessage ({ status }) {
  if (status === TestStatus.TESTING) return 'wait for test to finish'
  if (status === TestStatus.FAILED) return 'fix failed test before saving'
  return 'run capability tests before saving'
}

export function normalizeTestValues (protocol, values) {
  return {
    ...values,
    enabled: isTemplate(protocol) ? true : values.enabled
  }
}

export function persistedProtocolValues (protocol, fields, wallet) {
  const lud16Domain = walletLud16Domain(wallet.name)
  return fields.reduce((acc, field) => {
    let value = protocol.config?.[field.name]
    if (protocol.name === 'LN_ADDR' && field.name === 'address' && lud16Domain && value) {
      value = value.split('@')[0]
    }
    return {
      ...acc,
      [field.name]: value || ''
    }
  }, { enabled: protocol.enabled })
}

export function testErrorDetails (err, protocol) {
  const side = protocol.send ? 'send' : 'receive'
  const message = err?.graphQLErrors?.[0]?.message || err?.message || 'test failed'
  const detailLines = [
    `${protocolLogName(protocol)} ${side} failed: ${message}`,
    err?.networkError && `Network error: ${err.networkError.message}`,
    err?.cause && `Cause: ${err.cause.message || err.cause.toString?.()}`
  ].filter(Boolean)

  return {
    message: `${protocolDisplayName(protocol)} ${side} failed: ${message}`,
    details: detailLines.join('\n\n')
  }
}

export function firstValidationError (errors) {
  if (!errors) return null
  if (typeof errors === 'string') return errors
  if (Array.isArray(errors)) return errors.map(firstValidationError).find(Boolean)
  return Object.values(errors).map(firstValidationError).find(Boolean)
}

export function touchedFields (fields) {
  return fields.reduce((acc, field) => ({ ...acc, [field.name]: true }), {})
}

export function valuesFingerprint (values) {
  return JSON.stringify(Object.keys(values ?? {}).sort().reduce((acc, key) => {
    acc[key] = values[key]
    return acc
  }, {}))
}

export function hasFormValues (values, fields = []) {
  if (!values) return false
  if (fields.length === 0) return values.enabled !== false
  return Object.entries(values).some(
    ([key, value]) => key !== 'enabled' && value !== '' && value !== false && value !== undefined && value !== null
  )
}
