import { createHash } from 'crypto'
import { bech32 } from 'bech32'
import { lnAddrSchema, validateSchema } from './validate'
import { snFetch, FetchTimeoutError } from '@/lib/fetch'
import { WALLET_CREATE_INVOICE_TIMEOUT_MS } from './constants'
import { satsToMsats } from './format'
import { assertContentTypeJson, assertResponseOk, ResponseAssertError } from '@/lib/url'

export function encodeLNUrl (url) {
  const words = bech32.toWords(Buffer.from(url.toString(), 'utf8'))
  return bech32.encode('lnurl', words, 1023)
}

export function isLightningAddress (value) {
  return /^[^\s@]+@[^\s@]+$/.test(value)
}

export function lnurlPayMetadata (username) {
  const description = `Proxied payment to ${username}@stacker.news`
  const metadata = JSON.stringify([
    ['text/plain', description],
    ['text/identifier', `${username}@stacker.news`]
  ])
  return {
    metadata,
    description,
    descriptionHash: createHash('sha256').update(metadata).digest('hex')
  }
}

export async function lnAddrOptions (addr, { signal } = {}) {
  await lnAddrSchema().fields.addr.validate(addr)
  const [name, domain] = addr.split('@')
  let protocol = 'https'
  if (process.env.NODE_ENV === 'development') {
    // support HTTP and HTTPS during development
    protocol = process.env.NEXT_PUBLIC_URL.split('://')[0]
  }

  const unexpectedErrorMessage = 'Lightning address validation failed. Make sure you entered the correct address.'
  let body
  const method = 'GET'
  const url = `${protocol}://${domain}/.well-known/lnurlp/${name}`
  try {
    const res = await snFetch(url, { method, signal, timeout: WALLET_CREATE_INVOICE_TIMEOUT_MS })
    assertResponseOk(res, { method })
    assertContentTypeJson(res, { method })
    body = await res.json()
  } catch (err) {
    console.log('Error fetching lnurlp:', err)
    if (err instanceof ResponseAssertError || err instanceof FetchTimeoutError || err.name === 'AbortError') {
      throw err
    }
    if (err.name === 'SyntaxError') {
      throw new Error(`GET ${url}: invalid JSON`)
    }
    throw new Error(unexpectedErrorMessage)
  }
  if (body.status === 'ERROR') {
    // if the response doesn't adhere to spec by providing a `reason` entry, returns a default error message
    throw new Error(body.reason ?? unexpectedErrorMessage)
  }

  const { minSendable, maxSendable, ...leftOver } = body
  return { addr, min: minSendable / 1000, max: maxSendable / 1000, ...leftOver }
}

export function lnAddrPayerData (values, options, me) {
  const payer = {
    identifier: options.payerData?.identifier && values.identifier ? `${me.name}@stacker.news` : undefined,
    name: options.payerData?.name ? values.name : undefined,
    email: options.payerData?.email ? values.email : undefined
  }

  for (const key of ['identifier', 'name', 'email']) {
    if (options.payerData?.[key]?.mandatory && !payer[key]) {
      throw new Error(`${key} is required`)
    }
  }

  return compactObject(payer)
}

export function lnAddrCallbackUrl (options, { msats, comment, payer }) {
  const callback = new URL(options.callback)
  callback.searchParams.append('amount', msats)

  if (comment?.length && options.commentAllowed >= comment.length) {
    callback.searchParams.append('comment', comment)
  }

  if (Object.keys(payer || {}).length > 0) {
    callback.searchParams.append('payerdata', JSON.stringify(payer))
  }

  return callback
}

export async function fetchLnAddrInvoice (
  { addr, amount, maxFee = 0, comment, ...payerValues },
  { me, options, signal, validateInvoice } = {}
) {
  options = options?.callback && options.addr === addr ? options : await lnAddrOptions(addr, { signal })
  await validateSchema(lnAddrSchema, { addr, amount, maxFee, comment, ...payerValues }, options)

  const msats = satsToMsats(Number(amount))
  const payer = lnAddrPayerData(payerValues, options, me)
  const callback = lnAddrCallbackUrl(options, { msats, comment, payer })
  const body = await fetchLnAddrCallback(callback, { signal })

  if (!body.pr) {
    throw new Error('lightning address did not return a bolt11 invoice')
  }

  await validateInvoice?.(body.pr, msats)

  return { ...body, pr: body.pr.toLowerCase() }
}

export async function fetchLnAddrCallback (url, { signal } = {}) {
  const method = 'GET'
  const res = await snFetch(url.toString(), { method, signal, timeout: WALLET_CREATE_INVOICE_TIMEOUT_MS })
  assertResponseOk(res, { method })
  assertContentTypeJson(res, { method })

  const body = await res.json()
  if (body.status === 'ERROR') {
    throw new Error(body.reason ?? 'lightning address failed')
  }

  return body
}

function compactObject (object) {
  return Object.fromEntries(Object.entries(object).filter(([, value]) => !!value))
}
