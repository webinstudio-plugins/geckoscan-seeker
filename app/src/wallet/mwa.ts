import { transact, type Web3MobileWallet } from '@solana-mobile/mobile-wallet-adapter-protocol-web3js'
import { PublicKey, type VersionedTransaction } from '@solana/web3.js'
import { randomUUID } from 'expo-crypto'
import { Buffer } from 'buffer'
import { challenge, verifyProof, type Network, type Proof, type Session } from './proof'

// The signing identity must be chosen by the publisher, never by user-entered proxy URLs.
const identity = {
  name: 'GeckoScan Seeker',
  ...(process.env.EXPO_PUBLIC_DAPP_ORIGIN
    ? { uri: process.env.EXPO_PUBLIC_DAPP_ORIGIN }
    : {
        uri: 'https://github.com/webinstudio-plugins/geckoscan-seeker/',
        icon: 'raw/refs/heads/main/app/assets/icon.png',
      }),
}
export type Operation =
  { type: 'connect' } | { type: 'proof'; mint?: string } | { type: 'transaction'; transaction: VersionedTransaction }
export type Result = { session: Session; proof?: Proof; signed?: VersionedTransaction }

async function request(
  wallet: Web3MobileWallet,
  network: Network,
  previous: Session | null,
  op: Operation,
): Promise<Result> {
  const auth = await wallet.authorize({
    identity,
    chain: network === 'devnet' ? 'solana:devnet' : 'solana:mainnet',
    ...(previous ? { auth_token: previous.token } : {}),
  })
  const account = auth.accounts[0]
  if (!account) throw new Error('No account was shared. Authorize one wallet account.')
  const bytes = 'publicKey' in account ? account.publicKey : Buffer.from(account.address, 'base64')
  if (bytes.length !== 32) throw new Error('Invalid public key from wallet.')
  const address = new PublicKey(bytes).toBase58()
  if (previous && previous.address !== address)
    throw new Error('Wallet changed. Disconnect and reconnect before signing.')
  const session: Session = { address, network, token: auth.auth_token, walletUri: auth.wallet_uri_base || undefined }
  if (op.type === 'connect') return { session }
  if (op.type === 'proof') {
    const message = challenge(address, network, randomUUID(), op.mint)
    const [signed] = await wallet.signMessages({
      addresses: [Buffer.from(Array.from(bytes)).toString('base64')],
      payloads: [new Uint8Array(Buffer.from(message, 'utf8'))],
    })
    if (!signed) throw new Error('The wallet did not return a signature.')
    const signature = verifyProof(address, message, signed)
    return { session, proof: { address, network, mint: op.mint, message, signature, verifiedAt: Date.now() } }
  }
  const [signed] = await wallet.signTransactions({ transactions: [op.transaction] })
  if (!signed) throw new Error('The wallet did not return a signed transaction.')
  return { session, signed }
}

export async function walletRequest(network: Network, session: Session | null, op: Operation): Promise<Result> {
  const previous = session?.network === network ? session : null
  if (op.type === 'transaction' && !previous) throw new Error('Reconnect before reviewing a transaction.')
  const result = await transact(
    (wallet) => request(wallet, network, previous, op),
    previous?.walletUri ? { baseUri: previous.walletUri } : undefined,
  )
  return result
}

export async function revoke(session: Session) {
  await transact(
    (wallet) => wallet.deauthorize({ auth_token: session.token }),
    session.walletUri ? { baseUri: session.walletUri } : undefined,
  )
}

export function walletError(err: unknown) {
  const code = (err as { code?: unknown })?.code
  if (code === 'ERROR_WALLET_NOT_FOUND' || /no wallet|not found|no compatible/i.test(String(err))) {
    return 'Install an MWA wallet such as Phantom, Solflare or Fake Wallet, then try again.'
  }
  if (code === -1) return 'Wallet authorization expired or declined. Disconnect and connect again.'
  if (code === -3 || /cancel|declin|closed|rejected/i.test(String(err))) return 'Wallet request cancelled.'
  return err instanceof Error ? err.message.slice(0, 210) : 'The wallet did not complete this request.'
}
