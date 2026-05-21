import { msatsSatsFloor } from '@/lib/format'
import { fetchLnAddrCallback, lnAddrCallbackUrl, lnAddrOptions } from '@/lib/lnurl'

export const name = 'LN_ADDR'

export const createInvoice = async (
  { msats, description },
  { address },
  { signal }
) => {
  const options = await lnAddrOptions(address, { signal })
  const { min } = options

  if (!msats) {
    // use min sendable amount by default
    msats = 1_000 * min
  }

  // create invoices with a minimum amount of 1 sat
  msats = Math.max(msats, 1_000)

  // most lnurl providers suck nards so we have to floor to nearest sat
  msats = msatsSatsFloor(msats)

  const body = await fetchLnAddrCallback(lnAddrCallbackUrl(
    options,
    { msats, comment: description }
  ), { signal })

  return body.pr
}

export const testCreateInvoice = async ({ address }, { signal }) => {
  return await createInvoice({ msats: undefined }, { address }, { signal })
}
