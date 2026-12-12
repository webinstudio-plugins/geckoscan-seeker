import {
  AddressLookupTableAccount,
  AddressLookupTableProgram,
  PublicKey,
  type VersionedTransaction,
} from '@solana/web3.js'
import { Buffer } from 'buffer'
import { SOL } from '../../../shared/tokens'
import { rpc } from './portfolio'
import {
  buildDevnetWrap,
  parseOrder,
  readOutputMint,
  verifyRoute,
  verifySigned,
  type Order,
  type Intent,
  SLIPPAGE,
} from './transactions'
import type { Network } from './proof'

export type Review = {
  network: Network
  owner: string
  output: string
  decimals: number
  amount: number
  tx: VersionedTransaction
  expected: Uint8Array
  order: Order | null
  created: number
  lastBlock: number
  fee: number
}
async function jupiter(path: string, body?: object) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), body ? 65000 : 15000)
  try {
    const response = await fetch('https://api.jup.ag/swap/v2/' + path, {
      signal: controller.signal,
      redirect: 'error',
      method: body ? 'POST' : 'GET',
      ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
    })
    if (!response.ok)
      throw new Error(
        body
          ? 'Submission status unknown. Check the wallet before retrying.'
          : 'Jupiter could not quote this route. Check the SOL balance and retry.',
      )
    return await response.json()
  } finally {
    clearTimeout(timer)
  }
}
export async function buildReview(network: Network, intent: Intent): Promise<Review> {
  const created = Date.now()
  const conn = rpc(network)
  if (network === 'devnet') {
    const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash()
    const tx = buildDevnetWrap(new PublicKey(intent.owner), intent.amount, blockhash)
    const fee = await conn.getFeeForMessage(tx.message)
    if (fee.value === null) throw new Error('Network fee unavailable. Refresh the review.')
    return {
      ...intent,
      output: SOL,
      decimals: 9,
      network,
      tx,
      created,
      order: null,
      lastBlock: lastValidBlockHeight,
      expected: tx.message.serialize(),
      fee: fee.value,
    }
  }
  const params =
    'inputMint=' +
    SOL +
    '&outputMint=' +
    intent.output +
    '&amount=' +
    intent.amount +
    '&taker=' +
    intent.owner +
    '&slippageBps=' +
    SLIPPAGE +
    '&excludeRouters=jupiterz,dflow,okx'
  const order: Order = await jupiter('order?' + params)
  if (!order.transaction) throw new Error('No funded Jupiter route. Check your mainnet SOL balance.')
  const parsed = parseOrder(order, intent)
  const keys = parsed.message.addressTableLookups.map((a) => a.accountKey)
  const [mint, ...accounts] = await conn.getMultipleAccountsInfo([new PublicKey(intent.output), ...keys])
  const { decimals, program } = readOutputMint(mint ?? null)
  const tables = accounts.map((account, i) => {
    if (!account?.owner.equals(AddressLookupTableProgram.programId))
      throw new Error('A swap address table is unavailable. Refresh the quote.')
    return new AddressLookupTableAccount({ key: keys[i]!, state: AddressLookupTableAccount.deserialize(account.data) })
  })
  const tx = verifyRoute(order, intent, tables, program)
  return {
    ...intent,
    decimals,
    network,
    tx,
    order,
    expected: tx.message.serialize(),
    created,
    lastBlock: Number(order.lastValidBlockHeight),
    fee: order.signatureFeeLamports + order.prioritizationFeeLamports + order.rentFeeLamports,
  }
}

export async function submit(review: Review, signed: VersionedTransaction) {
  verifySigned(signed, review.expected, review.owner)
  const conn = rpc(review.network)
  if ((await conn.getBlockHeight()) > review.lastBlock || Date.now() - review.created > 45000)
    throw new Error('Quote expired. Nothing was submitted.')
  if (review.network === 'devnet' && !review.order) {
    return await conn.sendRawTransaction(signed.serialize(), { skipPreflight: false, maxRetries: 2 })
  }
  if (!review.order || review.network !== 'mainnet') throw new Error('Network changed. Request a new review.')
  const result = await jupiter('execute', {
    signedTransaction: Buffer.from(signed.serialize()).toString('base64'),
    requestId: review.order.requestId,
    lastValidBlockHeight: review.order.lastValidBlockHeight,
  })
  if (result.status !== 'Success' || !result.signature)
    throw new Error('Jupiter did not confirm. Check wallet activity before trying again.')
  return String(result.signature)
}
