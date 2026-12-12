import { MarketError, type Read } from './model.ts'

export async function getJson(url: string, headers: Record<string, string> = {}, timeout = 9500): Promise<unknown> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  try {
    const response = await fetch(url, { signal: controller.signal, headers, redirect: 'error' })
    if (response.status === 429) throw new MarketError(429, 'Price service is busy. Retry in a minute.')
    if (response.status === 404) throw new MarketError(404, 'No market was found for this mint.')
    if (!response.ok) throw new MarketError(502, 'Market service unavailable. Please retry.')
    return await response.json()
  } catch (err) {
    if (err instanceof MarketError) throw err
    throw new MarketError(503, 'Check your connection and try again.')
  } finally {
    clearTimeout(timer)
  }
}

export const publicRead: Read = async (path) => {
  if (!path.startsWith('/onchain/')) throw new MarketError(400, 'Unsupported market endpoint.')
  return getJson('https://api.geckoterminal.com/api/v2/' + path.slice(9), { Accept: 'application/json' })
}
