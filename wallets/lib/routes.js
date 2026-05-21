export const REWARD_SATS_KEY = 'reward-sats'
export const COWBOY_CREDITS_KEY = 'cowboy-credits'
export const ADD_WALLET_ROUTE = 'add'
export const ADD_WALLET_KEY = 'add-wallet'
export const EXTERNAL_WALLET_PREFIX = 'wallet-'
export const WALLET_DETAIL_TABS = ['configure', 'logs', 'activity']
export const WALLET_HOME_ROUTES = new Set([REWARD_SATS_KEY, COWBOY_CREDITS_KEY, ADD_WALLET_ROUTE])

export function walletKey (wallet) {
  return `${EXTERNAL_WALLET_PREFIX}${wallet.id}`
}

export function walletSelectionKey (routeWalletId) {
  if (!routeWalletId) return null
  if (routeWalletId === ADD_WALLET_ROUTE) return ADD_WALLET_KEY
  if ([REWARD_SATS_KEY, COWBOY_CREDITS_KEY, ADD_WALLET_KEY].includes(routeWalletId)) return routeWalletId
  return `${EXTERNAL_WALLET_PREFIX}${routeWalletId}`
}

export function walletRoute (entry) {
  if (entry.kind === 'external') return `/wallets/${entry.wallet.id}`
  if (entry.key === ADD_WALLET_KEY) return `/wallets/${ADD_WALLET_ROUTE}`
  return `/wallets/${entry.key}`
}
