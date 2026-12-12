export const SOL = 'So11111111111111111111111111111111111111112'
export const SKR = 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3'
export const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'

export const featured = [
  { symbol: 'SKR', name: 'Seeker', mint: SKR, id: 'seeker', decimals: 6 },
  { symbol: 'SOL', name: 'Solana', mint: SOL, id: 'solana', decimals: 9 },
  { symbol: 'BONK', name: 'Bonk', mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', id: 'bonk', decimals: 5 },
  {
    symbol: 'JUP',
    name: 'Jupiter',
    mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    id: 'jupiter-exchange-solana',
    decimals: 6,
  },
  {
    symbol: 'WIF',
    name: 'dogwifhat',
    mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
    id: 'dogwifcoin',
    decimals: 6,
  },
  { symbol: 'USDC', name: 'USD Coin', mint: USDC, id: 'usd-coin', decimals: 6 },
] as const

export const stocks = [
  { symbol: 'NVDAx', name: 'NVIDIA xStock', mint: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh', id: 'nvda' },
  { symbol: 'TSLAx', name: 'Tesla xStock', mint: 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB', id: 'tsla' },
  { symbol: 'AAPLx', name: 'Apple xStock', mint: 'XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp', id: 'aapl' },
  { symbol: 'SPYx', name: 'S&P 500 xStock', mint: 'XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W', id: 'spy' },
  { symbol: 'QQQx', name: 'Nasdaq xStock', mint: 'Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ', id: 'qqq' },
  { symbol: 'GLDx', name: 'Gold xStock', mint: 'Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re', id: 'gld' },
] as const

// A Solana address encodes exactly 32 bytes, including leading zero bytes.
export function isMint(s: unknown): s is string {
  if (typeof s !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)) return false
  const digits = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
  let bytes = s.match(/^1*/)?.[0].length ?? 0
  let n = 0n
  for (const c of s) n = n * 58n + BigInt(digits.indexOf(c))
  while (n > 0n) {
    bytes++
    n >>= 8n
  }
  return bytes === 32
}
