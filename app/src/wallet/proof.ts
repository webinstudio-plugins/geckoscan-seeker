import { PublicKey } from '@solana/web3.js'
import { Buffer } from 'buffer'
import nacl from 'tweetnacl'
import { isMint } from '../../../shared/tokens.ts'

export type Network = 'devnet' | 'mainnet'
export type Proof = {
  address: string
  network: Network
  mint?: string
  message: string
  signature: string
  verifiedAt: number
}
export type Session = { address: string; token: string; network: Network; walletUri?: string }

export function challenge(address: string, network: Network, nonce: string, mint?: string, now = Date.now()) {
  if (!isMint(address) || (mint !== undefined && !isMint(mint)) || !/^[a-fA-F\d-]{16,64}$/.test(nonce)) {
    throw new Error('Invalid proof parameters.')
  }
  return [
    'GeckoScan Seeker | Wallet proof',
    'I confirm this wallet for a local check. No transfer or trade.',
    'Wallet ' + address,
    'Chain solana:' + network,
    ...(mint ? ['Scanned Solana mainnet mint ' + mint] : []),
    'Issued ' + new Date(now).toISOString(),
    'Nonce ' + nonce,
  ].join('\n')
}

// Wallets normally return message || Ed25519 signature. Some return a detached signature.
export function verifyProof(address: string, message: string, signed: Uint8Array) {
  const bytes = Buffer.from(message, 'utf8')
  const matching = signed.length === bytes.length + 64 && bytes.every((b, i) => b === signed[i])
  if (signed.length !== 64 && !matching) throw new Error('The wallet signed a different message.')
  const sig = signed.slice(-64)
  if (!nacl.sign.detached.verify(bytes, sig, new PublicKey(address).toBytes())) {
    throw new Error('Signature verification failed. Reconnect the intended account.')
  }
  return Buffer.from(sig).toString('base64')
}
