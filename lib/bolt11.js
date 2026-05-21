import { decode as decodeBolt11 } from 'light-bolt11-decoder'
import { bech32 } from 'bech32'
import { secp256k1 } from '@noble/curves/secp256k1'
import { sha256 } from '@noble/hashes/sha2.js'

const SIGNATURE_WORD_COUNT = 104
const SIGNATURE_BYTE_COUNT = 65

export function safeDecodeBolt11 (bolt11) {
  if (!bolt11) return null
  try {
    return decodeBolt11(bolt11)
  } catch {
    return null
  }
}

export function bolt11Section (decoded, name) {
  return decoded?.sections?.find(section => section.name === name)
}

export function looksLikeBolt11 (value) {
  return /^ln(?:bc|tb|bcrt|tbs)/i.test(value)
}

export function isBolt11PaymentRequest (value) {
  return Boolean(safeDecodeBolt11(value))
}

export function bolt11Msats (bolt11) {
  const amount = bolt11Section(safeDecodeBolt11(bolt11), 'amount')?.value
  return amount ? BigInt(amount) : null
}

export function assertBolt11Msats (bolt11, expectedMsats) {
  const decoded = safeDecodeBolt11(bolt11)
  if (!decoded) {
    throw new Error('invalid bolt11 invoice')
  }
  const msats = bolt11Section(decoded, 'amount')?.value
  if (!msats || BigInt(msats) !== BigInt(expectedMsats)) {
    throw new Error('invoice has incorrect amount')
  }
}

export function bolt11PaymentHash (bolt11) {
  return bolt11Section(safeDecodeBolt11(bolt11), 'payment_hash')?.value
}

export function bolt11Pubkey (bolt11, decoded = safeDecodeBolt11(bolt11)) {
  return bolt11Section(decoded, 'payee')?.value ?? recoverBolt11Pubkey(bolt11)
}

export function toBolt11Payment (bolt11) {
  return {
    bolt11,
    hash: bolt11PaymentHash(bolt11),
    msatsRequested: bolt11Msats(bolt11)
  }
}

export function bolt11QrTransform (value) {
  return `lightning:${value.toUpperCase()}`
}

export function normalizePaymentTarget (value) {
  const raw = value?.trim() ?? ''
  if (!raw) return raw

  try {
    const url = new URL(raw)
    for (const [key, lightning] of url.searchParams) {
      if (key.toLowerCase() === 'lightning' && lightning) return lightning
    }
  } catch {
    // Not a URL-like payment target; fall through to direct BOLT11 handling.
  }

  const lower = raw.toLowerCase()
  if (lower.startsWith('lightning:')) {
    return raw.slice('lightning:'.length)
  }
  return raw
}

function recoverBolt11Pubkey (bolt11) {
  try {
    const { prefix, words } = bech32.decode(bolt11.toLowerCase(), Number.MAX_SAFE_INTEGER)
    const signatureWords = words.slice(-SIGNATURE_WORD_COUNT)
    const signedWords = words.slice(0, -SIGNATURE_WORD_COUNT)
    const signature = wordsToBytes(signatureWords)
    if (signature.length !== SIGNATURE_BYTE_COUNT) return null

    const recovery = signature[SIGNATURE_BYTE_COUNT - 1]
    const signatureBytes = signature.slice(0, -1)
    const hash = sha256(concatBytes(asciiBytes(prefix), wordsToBytes(signedWords)))
    return bytesToHex(
      secp256k1.Signature
        .fromCompact(signatureBytes)
        .addRecoveryBit(recovery)
        .recoverPublicKey(hash)
        .toRawBytes(true)
    )
  } catch {
    return null
  }
}

function wordsToBytes (words) {
  let bits = 0
  let value = 0
  const bytes = []

  for (const word of words) {
    value = (value << 5) | word
    bits += 5

    while (bits >= 8) {
      bits -= 8
      bytes.push((value >> bits) & 0xff)
    }
  }

  if (bits) {
    bytes.push((value << (8 - bits)) & 0xff)
  }

  return Uint8Array.from(bytes)
}

function asciiBytes (value) {
  return Uint8Array.from(value, char => char.charCodeAt(0))
}

function concatBytes (...byteArrays) {
  const length = byteArrays.reduce((total, bytes) => total + bytes.length, 0)
  const result = new Uint8Array(length)
  let offset = 0

  for (const bytes of byteArrays) {
    result.set(bytes, offset)
    offset += bytes.length
  }

  return result
}

function bytesToHex (bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}
