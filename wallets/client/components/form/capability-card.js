import { useCallback, useEffect, useMemo, useState } from 'react'
import { InputGroup } from 'react-bootstrap'
import classNames from 'classnames'
import styles from '@/styles/wallet.module.css'
import { CopyButton, Form, Input, PasswordInput } from '@/components/form'
import AccordianItem from '@/components/accordian-item'
import Text from '@/components/text'
import Info from '@/components/info'
import { isTemplate, protocolDisplayName, protocolFormId, protocolLogName, walletLud16Domain } from '@/wallets/lib/util'
import { useTestSendPayment, useTestCreateInvoice } from '@/wallets/client/hooks'
import { useFormikContext } from 'formik'
import { useWallet, useWalletFormState, useProtocolForm, useClearWalletProtocolForm, hasProtocolConfig } from './hooks'
import { parseNwcUrl } from '@/wallets/lib/validate'
import { CapabilityStatus, TestStatus, firstValidationError, getCapabilityStatus, getNextTestStatus, hasFormValues, isSavedProtocol, normalizeTestValues, persistedProtocolValues, setCapabilityTestStatus, testErrorDetails, touchedFields, valuesFingerprint } from './test-status'

export function CapabilityCard ({ title, subtitle, icon, tone, protocols, preferredProtocolName, forcePreferredProtocol, onMethodChange, onNwcLud16, optional = false, testState, setTestState }) {
  const [formState] = useWalletFormState()
  const clearProtocolForm = useClearWalletProtocolForm()
  const [showProtocolChoices, setShowProtocolChoices] = useState(false)
  const initialProtocol = useMemo(() => {
    return protocols.find(protocol => hasProtocolConfig(formState[protocolFormId(protocol)])) ??
      protocols.find(protocol => protocol.name === preferredProtocolName) ??
      protocols[0]
  }, [protocols, formState, preferredProtocolName])
  const [selectedProtocolName, setSelectedProtocolName] = useState(initialProtocol?.name)
  const [hasSelectedProtocol, setHasSelectedProtocol] = useState(false)

  useEffect(() => {
    if (!protocols.find(protocol => protocol.name === selectedProtocolName)) {
      setSelectedProtocolName(initialProtocol?.name)
      setHasSelectedProtocol(false)
    }
  }, [protocols, selectedProtocolName, initialProtocol])

  const protocol = protocols.find(protocol => protocol.name === selectedProtocolName) ?? initialProtocol
  const formId = protocolFormId(protocol)
  const protocolState = formState[formId]
  const configured = hasProtocolConfig(protocolState)
  const status = getCapabilityStatus(protocolState, testState[formId])
  const [open, setOpen] = useState(configured)

  useEffect(() => {
    if (selectedProtocolName === preferredProtocolName) return
    if ((forcePreferredProtocol || (!configured && !hasSelectedProtocol)) && protocols.find(protocol => protocol.name === preferredProtocolName)) {
      setSelectedProtocolName(preferredProtocolName)
    }
  }, [configured, forcePreferredProtocol, hasSelectedProtocol, preferredProtocolName, protocols, selectedProtocolName])

  useEffect(() => {
    if (configured) setOpen(true)
  }, [configured])

  if (!protocol) return null

  const onRemove = async () => {
    if (!configured) return
    if (!window.confirm(`Remove ${protocol.send ? 'send' : 'receive'} from this wallet? This change is saved when you save the wallet.`)) return

    clearProtocolForm(formId)
    setTestState(({ [formId]: _removed, ...testState }) => testState)
    setOpen(false)
  }

  const onCancel = () => {
    protocols.forEach(protocol => clearProtocolForm(protocolFormId(protocol)))
    setTestState(testState => {
      const protocolIds = new Set(protocols.map(protocol => protocolFormId(protocol)))
      return Object.fromEntries(Object.entries(testState).filter(([id]) => !protocolIds.has(id)))
    })
    setShowProtocolChoices(false)
    setOpen(false)
  }

  return (
    <section
      className={classNames(
        styles.capabilityCard,
        tone === 'send' && styles.sendCapabilityCard,
        tone === 'receive' && styles.receiveCapabilityCard,
        tone === 'fallback' && styles.fallbackCapabilityCard,
        optional && styles.optionalCapabilityCard
      )}
    >
      <div className={classNames(styles.capabilityHeader, 'd-flex align-items-start justify-content-between gap-3 flex-nowrap')}>
        <div className={styles.capabilityTitleBlock}>
          <div className={classNames(styles.capabilityTitleRow, 'd-flex align-items-center')}>
            {icon && <span className={classNames(styles.capabilityIcon, 'd-inline-flex align-items-center justify-content-center flex-shrink-0')}>{icon}</span>}
            <h2>{title}</h2>
          </div>
          <div className={classNames(styles.capabilitySubtitle, 'text-truncate text-muted')}>
            {subtitle}
            {protocols.length > 1 && ` via ${protocolDisplayName(protocol)}`}
          </div>
        </div>
        <CapabilityStatus status={status} />
      </div>

      {open
        ? (
          <>
            {protocols.length > 1 && (
              <CapabilityMethodPicker
                protocol={protocol}
                protocols={protocols}
                showChoices={showProtocolChoices}
                setShowChoices={setShowProtocolChoices}
                onSelect={(option) => {
                  const selectedFormId = protocolFormId(option)
                  const capabilityFormIds = new Set(protocols.map(protocol => protocolFormId(protocol)))
                  const selectedConfigured = hasProtocolConfig(formState[selectedFormId])
                  protocols.forEach(protocol => {
                    const protocolFormIdValue = protocolFormId(protocol)
                    if (protocolFormIdValue !== selectedFormId) clearProtocolForm(protocolFormIdValue)
                  })
                  setTestState(testState => {
                    const nextTestState = Object.fromEntries(
                      Object.entries(testState).filter(([id]) => id === selectedFormId || !capabilityFormIds.has(id))
                    )
                    if (!selectedConfigured) {
                      nextTestState[selectedFormId] = {
                        status: TestStatus.NEEDS_TEST,
                        error: null,
                        details: null,
                        protocol: option
                      }
                    }
                    return nextTestState
                  })
                  setSelectedProtocolName(option.name)
                  setHasSelectedProtocol(true)
                  onMethodChange?.(option.name)
                  setShowProtocolChoices(false)
                }}
              />
            )}
            <CapabilityProtocolForm
              key={formId}
              protocol={protocol}
              testState={testState}
              setTestState={setTestState}
              onNwcLud16={onNwcLud16}
              onRemove={configured ? onRemove : null}
              onCancel={!configured ? onCancel : null}
            />
          </>
          )
        : (
          <button
            type='button'
            className={classNames(styles.textButton, styles.infoTextButton, 'align-self-start')}
            onClick={() => setOpen(true)}
          >
            + add
          </button>
          )}
    </section>
  )
}

function CapabilityMethodPicker ({ protocol, protocols, showChoices, setShowChoices, onSelect }) {
  return (
    <div className={styles.capabilityMethod}>
      <strong>{protocolDisplayName(protocol)}</strong>
      <button
        type='button'
        className={classNames(styles.textButton, styles.capabilityTextButton)}
        onClick={() => setShowChoices(show => !show)}
      >
        {showChoices ? 'hide options' : 'change connection'}
      </button>
      {showChoices && (
        <div className={classNames(styles.capabilityProtocolSelector, 'd-flex flex-wrap gap-2')}>
          {protocols.map(option => (
            <button
              key={protocolFormId(option)}
              type='button'
              className={classNames(
                styles.chip,
                option.name === protocol.name && styles.chipActive
              )}
              onClick={() => onSelect(option)}
            >
              {protocolDisplayName(option)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function CapabilityProtocolForm ({ protocol, testState, setTestState, onNwcLud16, onRemove, onCancel }) {
  const wallet = useWallet()
  const testSendPayment = useTestSendPayment(protocol)
  const testCreateInvoice = useTestCreateInvoice(protocol)
  const [{ fields, initial, schema }, setFormState] = useProtocolForm(protocol)
  const formId = protocolFormId(protocol)
  const status = testState[formId]?.status
  const error = testState[formId]?.error
  const details = testState[formId]?.details
  const action = status === TestStatus.TESTED ? 'test again' : 'test'

  const testAndSave = useCallback(async (values) => {
    const lud16Domain = walletLud16Domain(wallet.name)
    values = normalizeTestValues(protocol, values)
    if (values.address && lud16Domain) {
      values.address = `${values.address}@${lud16Domain}`
    }

    if (values.enabled !== false) {
      if (protocol.send) {
        const additionalValues = await testSendPayment(values)
        values = { ...values, ...additionalValues }
      } else {
        await testCreateInvoice(values)
      }
    }

    setFormState(values)
    return values
  }, [protocol, wallet, setFormState, testSendPayment, testCreateInvoice])

  const onTest = useCallback(async (values) => {
    const testValues = normalizeTestValues(protocol, values)
    const fingerprint = valuesFingerprint(testValues)
    setCapabilityTestStatus(setTestState, formId, { status: TestStatus.TESTING, error: null, details: null, fingerprint, protocol })

    try {
      await testAndSave(values)
      setCapabilityTestStatus(setTestState, formId, { status: TestStatus.TESTED, error: null, details: null, fingerprint, protocol })
    } catch (err) {
      const { message, details } = testErrorDetails(err, protocol)
      setCapabilityTestStatus(setTestState, formId, {
        status: TestStatus.FAILED,
        error: message,
        details,
        fingerprint,
        protocol
      })
    }
  }, [formId, protocol, setTestState, testAndSave])

  const onInvalid = useCallback((errors, values) => {
    const testValues = normalizeTestValues(protocol, values)
    const fingerprint = valuesFingerprint(testValues)
    const { message, details } = testErrorDetails(
      { message: firstValidationError(errors) || 'fix validation errors before testing' },
      protocol
    )
    setCapabilityTestStatus(setTestState, formId, {
      status: TestStatus.FAILED,
      error: message,
      details,
      fingerprint,
      protocol
    })
  }, [formId, protocol, setTestState])

  return (
    <Form
      enableReinitialize
      initial={initial}
      schema={schema}
      onSubmit={onTest}
      className={classNames(styles.capabilityForm, 'd-flex flex-column gap-3')}
    >
      <CapabilityFormStatusTracker
        protocol={protocol}
        fields={fields}
        savedFingerprint={valuesFingerprint(normalizeTestValues(protocol, persistedProtocolValues(protocol, fields, wallet)))}
        setTestState={setTestState}
      />
      {fields.length === 0 && (
        <p className='text-muted mb-0'>
          No configuration needed for {protocolDisplayName(protocol)}.
        </p>
      )}
      {fields.map(field => <WalletProtocolFormField key={field.name} protocol={protocol} onNwcLud16={onNwcLud16} {...field} />)}

      {error && <CapabilityError message={error} details={details} protocol={protocol} />}

      <CapabilityTestRow protocol={protocol} fields={fields} status={status} action={action} onTest={onTest} onInvalid={onInvalid} />
      <CapabilityStateRow
        protocol={protocol}
        testAndSave={testAndSave}
        setTestState={setTestState}
        onRemove={onRemove}
        onCancel={onCancel}
      />
    </Form>
  )
}

function CapabilityTestRow ({ protocol, fields, status, action, onTest, onInvalid }) {
  const { values } = useFormikContext()
  if (values.enabled === false) return null

  return (
    <div className={classNames(styles.capabilityTestRow, 'd-flex align-items-center justify-content-between gap-2 mt-1')}>
      <span className='text-truncate'>
        {protocol.send
          ? 'Test that this wallet can send payments.'
          : 'Test that this wallet can create invoices.'}
      </span>
      <CapabilityTestButton protocol={protocol} fields={fields} status={status} action={action} onTest={onTest} onInvalid={onInvalid} />
    </div>
  )
}

function CapabilityStateRow ({ protocol, testAndSave, setTestState, onRemove, onCancel }) {
  const formik = useFormikContext()
  const enabled = formik.values.enabled !== false
  const showToggle = !isTemplate(protocol)
  const formId = protocolFormId(protocol)

  const onEnabledChange = useCallback(async (e) => {
    const enabled = e.target.checked
    const values = { ...formik.values, enabled }
    const fingerprint = valuesFingerprint(normalizeTestValues(protocol, values))
    await formik.setFieldValue('enabled', enabled)

    if (!enabled) {
      await testAndSave(values)
    }

    setCapabilityTestStatus(setTestState, formId, {
      status: enabled ? TestStatus.NEEDS_TEST : TestStatus.SAVED,
      error: null,
      details: null,
      fingerprint,
      protocol
    })
  }, [formId, formik, protocol, setTestState, testAndSave])

  if (!showToggle && !onRemove && !onCancel) return null

  return (
    <div className='d-flex align-items-center justify-content-between gap-3 mt-1'>
      {onRemove && (
        <button
          type='button'
          className={classNames(styles.textButton, styles.dangerTextButton, 'align-self-center lh-1')}
          onClick={onRemove}
        >
          remove {protocol.send ? 'send' : 'receive'}
        </button>
      )}
      {onCancel && (
        <button
          type='button'
          className={classNames(styles.textButton, 'align-self-center lh-1')}
          onClick={onCancel}
        >
          cancel {protocol.send ? 'send' : 'receive'}
        </button>
      )}
      {showToggle && (
        <label className={styles.capabilitySwitch}>
          <input
            type='checkbox'
            role='switch'
            name='enabled'
            checked={enabled}
            onChange={onEnabledChange}
          />
          <span className={styles.capabilitySwitchTrack} aria-hidden='true' />
          <span className={styles.capabilitySwitchLabel}>{enabled ? 'enabled' : 'disabled'}</span>
        </label>
      )}
    </div>
  )
}

function CapabilityTestButton ({ protocol, fields, status, action, onTest, onInvalid }) {
  const formik = useFormikContext()
  const testing = status === TestStatus.TESTING

  const handleTest = async () => {
    const errors = await formik.validateForm()
    formik.setTouched(touchedFields(fields), true)
    if (Object.keys(errors).length > 0) {
      onInvalid(errors, formik.values)
      return
    }
    await onTest(formik.values)
  }

  return (
    <button
      type='button'
      className={classNames(styles.textButton, styles.infoTextButton, styles.capabilityTestButton)}
      disabled={testing || formik.isSubmitting}
      onClick={handleTest}
    >
      {testing ? `testing ${protocolLogName(protocol)}...` : action}
    </button>
  )
}

function CapabilityError ({ message, details }) {
  return (
    <div className={styles.capabilityError}>
      <div className='text-danger fw-bold line-height-sm'>{message}</div>
      <div className={classNames(styles.capabilityErrorActions, 'd-flex flex-wrap align-items-center')}>
        <CopyButton value={details || message} className={styles.textButton} size='sm' />
      </div>
      {details && (
        <AccordianItem
          header='details'
          body={<pre className={styles.capabilityErrorDetails}>{details}</pre>}
        />
      )}
    </div>
  )
}

function CapabilityFormStatusTracker ({ protocol, fields, savedFingerprint, setTestState }) {
  const { values } = useFormikContext()
  const [formState, setFormState] = useWalletFormState()
  const formId = protocolFormId(protocol)
  const configured = formState[formId]?.enabled !== false && hasProtocolConfig(formState[formId])
  const fingerprint = useMemo(() => valuesFingerprint(normalizeTestValues(protocol, values)), [protocol, values])
  const hasValues = useMemo(() => hasFormValues(values, fields), [values, fields])

  useEffect(() => {
    if (!hasValues && hasProtocolConfig(formState[formId])) {
      setFormState(formId, {
        name: protocol.name,
        send: protocol.send,
        __typename: isTemplate(protocol) ? 'WalletProtocolTemplate' : 'WalletProtocol',
        enabled: false,
        config: {}
      })
    }

    setTestState(prev => {
      const current = prev[formId]
      const nextStatus = getNextTestStatus({ current, configured, fingerprint, hasValues, saved: isSavedProtocol(formState[formId]), savedFingerprint, disabled: values.enabled === false })
      if (!nextStatus) return prev

      return {
        ...prev,
        [formId]: {
          status: nextStatus,
          error: nextStatus === TestStatus.FAILED ? current?.error : null,
          details: nextStatus === TestStatus.FAILED ? current?.details : null,
          fingerprint,
          protocol
        }
      }
    })
  }, [configured, fingerprint, formId, formState, hasValues, protocol, savedFingerprint, setFormState, setTestState])

  return null
}

function WalletProtocolFormField ({ protocol, type, onNwcLud16, ...props }) {
  const wallet = useWallet()
  const formik = useFormikContext()
  const { editable, help } = props
  const fieldProps = { ...props }
  delete fieldProps.validate
  delete fieldProps.encrypt
  delete fieldProps.editable
  delete fieldProps.help
  delete fieldProps.share
  const [upperHint, bottomHint] = Array.isArray(fieldProps.hint) ? fieldProps.hint : [null, fieldProps.hint]
  const parsedHelp = normalizeHelp(help)
  const readOnly = !!protocol.config?.[fieldProps.name] && editable === false
  const lud16Domain = walletLud16Domain(wallet.name)
  const label = (
    <div className='d-flex align-items-center'>
      {fieldProps.label}
      {parsedHelp && (
        <Info label={parsedHelp.label}>
          <Text>{parsedHelp.text}</Text>
        </Info>
      )}
      <small className={classNames('text-muted', !help && 'ms-2')}>
        {upperHint
          ? <Text>{upperHint}</Text>
          : (!fieldProps.required ? 'optional' : null)}
      </small>
    </div>
  )

  let append, onPaste, onChange
  if (fieldProps.name === 'address' && lud16Domain) {
    append = <InputGroup.Text className='text-monospace'>@{lud16Domain}</InputGroup.Text>
    onPaste = (e) => {
      e.preventDefault()
      const value = (e.clipboardData || window.clipboardData).getData('text')
      formik.setFieldValue(
        fieldProps.name,
        value.endsWith(`@${lud16Domain}`)
          ? value.slice(0, -`@${lud16Domain}`.length)
          : value
      )
    }
  }

  if (protocol.name === 'NWC' && protocol.send && fieldProps.name === 'url') {
    onChange = (formik, e) => {
      try {
        const { lud16 } = parseNwcUrl(e.target.value)
        if (lud16) onNwcLud16?.(lud16)
      } catch {
        // Ignore partial NWC strings while the user is still typing.
      }
    }
  }

  const inputProps = { ...fieldProps, hint: bottomHint, label, readOnly, append, onPaste, onChange }
  switch (type) {
    case 'text': {
      return <Input {...inputProps} />
    }
    case 'password':
      return <PasswordInput {...inputProps} />
    default:
      return null
  }
}

function normalizeHelp (help) {
  if (!help) return null
  const parseHelpText = text => Array.isArray(text) ? text.join('\n\n') : text
  if (typeof help === 'string') return { label: null, text: help }
  if (Array.isArray(help)) return { label: null, text: parseHelpText(help) }
  return { label: help.label, text: parseHelpText(help.text) }
}
