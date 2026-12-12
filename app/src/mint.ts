import { isMint } from '../../shared/tokens'

export function parseMint(input: string): string {
  const value = input.trim()
  if (!value || value.length > 800) throw new Error('Paste a Solana mint or scan a token QR code.')
  let mint = value
  if (/^solana:/i.test(value)) {
    const [target, query] = value.slice(7).split('?')
    const params = new URLSearchParams(query)
    if (params.getAll('spl-token').length > 1) throw new Error('The QR code has conflicting token addresses.')
    mint = params.get('spl-token') ?? target ?? ''
  } else if (/^https:\/\//i.test(value)) {
    const accepted =
      /^https:\/\/(?:(?:www\.)?solscan\.io\/token|explorer\.solana\.com\/address|(?:www\.)?geckoterminal\.com\/solana\/tokens|jup\.ag\/(?:tokens|token))\/([^/?#]+)\/?(?:[?#].*)?$/i.exec(
        value,
      )
    mint = accepted?.[1] ?? ''
  }
  if (!isMint(mint)) throw new Error('Enter a 32-byte Solana mint. Links and payment requests are never opened.')
  return mint
}
