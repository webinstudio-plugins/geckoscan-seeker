import { Connection, PublicKey, LAMPORTS_PER_SOL, type ParsedAccountData } from '@solana/web3.js'
import { isSeekerGenesisTokenMint, TOKEN_2022_PROGRAM_ADDRESS } from '@solana-mobile/skr-genesis-token'
import { SOL, SKR, featured, stocks, isMint } from '../../../shared/tokens'
import type { Quote, Value } from '../../../shared/model'
import type { Network } from './proof'

export const SPL = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')
export const EXTENSIONS = new PublicKey(TOKEN_2022_PROGRAM_ADDRESS)
export type Asset = { mint: string; quantity: number; native: boolean; decimals: number; extension: boolean }
export type Holdings = { assets: Asset[]; unavailable: string[]; genesis: string[] | null; skr: Value }
export function rpc(network: Network) {
  return new Connection(
    network === 'devnet' ? 'https://api.devnet.solana.com' : 'https://api.mainnet-beta.solana.com',
    {
      commitment: 'confirmed',
      disableRetryOnRateLimit: true,
      fetch: async (input, init) => {
        const controller = new AbortController()
        const timeout = setTimeout(() => controller.abort(), 14000)
        try {
          return await fetch(input, { ...init, signal: controller.signal })
        } finally {
          clearTimeout(timeout)
        }
      },
    },
  )
}
export function positions(rows: ParsedAccountData[], extension: boolean): Asset[] {
  const balances = new Map<string, Asset>()
  for (const { parsed } of rows) {
    const { mint, tokenAmount } = parsed?.info ?? {}
    const quantity = Number(tokenAmount?.uiAmountString)
    if (!isMint(mint) || !Number.isFinite(quantity) || quantity <= 0) continue
    const current = balances.get(mint)
    balances.set(mint, {
      mint,
      quantity: quantity + (current?.quantity ?? 0),
      native: false,
      decimals: tokenAmount.decimals,
      extension,
    })
  }
  return Array.from(balances.values())
}
export async function portfolio(owner: string, network: Network): Promise<Holdings> {
  const conn = rpc(network)
  const key = new PublicKey(owner)
  const [balance, legacy, tokens] = await Promise.allSettled([
    conn.getBalance(key),
    conn.getParsedTokenAccountsByOwner(key, { programId: SPL }),
    conn.getParsedTokenAccountsByOwner(key, { programId: EXTENSIONS }),
  ])
  const unavailable: string[] = []
  const assets: Asset[] = []
  if (balance.status === 'fulfilled')
    assets.push({ mint: SOL, native: true, quantity: balance.value / LAMPORTS_PER_SOL, decimals: 9, extension: false })
  else unavailable.push('SOL')
  if (legacy.status === 'fulfilled')
    assets.push(
      ...positions(
        legacy.value.value.map((v) => v.account.data),
        false,
      ),
    )
  else unavailable.push('SPL')
  if (tokens.status === 'fulfilled')
    assets.push(
      ...positions(
        tokens.value.value.map((v) => v.account.data),
        true,
      ),
    )
  else unavailable.push('Token-2022')
  if (unavailable.length === 3) throw new Error('Solana RPC did not return balances. Refresh in a moment.')
  const skr =
    network === 'mainnet'
      ? (assets.find((a) => a.mint === SKR)?.quantity ??
        (tokens.status === 'fulfilled' && legacy.status === 'fulfilled' ? 0 : null))
      : null
  let genesis: string[] | null = null
  if (tokens.status === 'fulfilled' && network === 'mainnet') {
    const candidates = assets
      .filter((a) => a.extension && a.decimals === 0 && a.quantity === 1)
      .map((a) => new PublicKey(a.mint))
    try {
      const verified: string[] = []
      for (let i = 0; i < candidates.length; i += 100) {
        const batch = candidates.slice(i, i + 100)
        const response = await conn.getMultipleAccountsInfo(batch)
        response.forEach((acc, index) => {
          if (acc?.owner.equals(EXTENSIONS) && isSeekerGenesisTokenMint(acc.data))
            verified.push(batch[index]!.toBase58())
        })
      }
      genesis = verified
    } catch {
      unavailable.push('Genesis')
    }
  }
  return { assets, unavailable, genesis, skr }
}

export const known = (mint: string) => [...featured, ...stocks].find((t) => t.mint === mint)
export function positionId(asset: Asset) {
  return asset.native ? 'native' : asset.mint
}
export function markToMarket(assets: Asset[], quotes: Quote[], costs: Record<string, number> = {}) {
  const rows = assets
    .map((asset) => {
      const q = quotes.find((q) => q.mint === asset.mint)
      const value = q?.price != null && q.price >= 0 ? asset.quantity * q.price : null
      const delta = value !== null && q?.change != null && q.change > -100 ? value - value / (1 + q.change / 100) : null
      const label = asset.native ? 'SOL' : asset.mint === SOL ? 'wSOL' : known(asset.mint)?.symbol
      const cost = costs[positionId(asset)]
      const estimated =
        cost != null && cost >= 0 && Number.isFinite(cost) && value !== null ? value - asset.quantity * cost : null
      return { ...asset, value, delta, label, estimated }
    })
    .sort((a, b) => (b.value ?? -1) - (a.value ?? -1))
  function sum(field: 'value' | 'delta' | 'estimated') {
    const items = rows.map((r) => r[field]).filter((v) => v !== null)
    return items.length ? items.reduce((acc, v) => acc + v, 0) : null
  }
  return {
    rows,
    value: sum('value'),
    delta: sum('delta'),
    estimated: sum('estimated'),
    covered: rows.filter((r) => r.estimated !== null).length,
    unpriced: rows.filter((r) => r.value === null).length,
  }
}
