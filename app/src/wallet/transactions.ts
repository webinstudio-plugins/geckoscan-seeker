import {
  AddressLookupTableAccount,
  ComputeBudgetProgram,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from '@solana/web3.js'
import { Buffer } from 'buffer'
import nacl from 'tweetnacl'
import { isMint, SOL } from '../../../shared/tokens'
import { SPL, EXTENSIONS } from './portfolio'

const ATA = new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL')
const WSOL = new PublicKey(SOL)
const JUP = new PublicKey('JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4')
export const SLIPPAGE = 50

export function lamports(input: string): number {
  const value = input.trim()
  if (!/^(?:\d{1,8}(?:\.\d{1,9})?|\.\d{1,9})$/.test(value))
    throw new Error('Enter SOL with at most nine decimal places.')
  const [integral, fraction = ''] = value.split('.')
  const n = Number(integral) * 1e9 + Number(fraction.padEnd(9, '0'))
  if (!Number.isSafeInteger(n) || n <= 0) throw new Error('Invalid SOL amount.')
  return n
}
export function tokenAccount(owner: PublicKey, mint: PublicKey, program = SPL) {
  return PublicKey.findProgramAddressSync([owner.toBuffer(), program.toBuffer(), mint.toBuffer()], ATA)[0]
}

export function buildDevnetWrap(owner: PublicKey, amount: number, recentBlockhash: string) {
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('Invalid wrap amount.')
  const dest = tokenAccount(owner, WSOL)
  const key = (pubkey: PublicKey, isWritable = false, isSigner = false) => ({ pubkey, isWritable, isSigner })
  const instructions = [
    new TransactionInstruction({
      programId: ATA,
      data: Buffer.from([1]), // CreateIdempotent
      keys: [key(owner, true, true), key(dest, true), key(owner), key(WSOL), key(SystemProgram.programId), key(SPL)],
    }),
    SystemProgram.transfer({ fromPubkey: owner, toPubkey: dest, lamports: amount }),
    new TransactionInstruction({ programId: SPL, keys: [key(dest, true)], data: Buffer.from([17]) }), // SyncNative
  ]
  const msg = new TransactionMessage({ payerKey: owner, recentBlockhash, instructions }).compileToV0Message()
  return new VersionedTransaction(msg)
}

export type Order = {
  requestId: string
  router: string
  taker: string
  inputMint: string
  outputMint: string
  inAmount: string
  outAmount: string
  otherAmountThreshold: string
  swapMode: string
  slippageBps: number
  feeBps: number
  priceImpact?: number
  signatureFeeLamports: number
  prioritizationFeeLamports: number
  rentFeeLamports: number
  transaction: string
  lastValidBlockHeight: string
}
export type Intent = { owner: string; output: string; amount: number }
function requireMatch(value: unknown): asserts value {
  if (!value) throw new Error('This route does not match the reviewed swap. Request another quote.')
}
// SPL Mint and Token-2022 share an 82-byte base layout. An extended mint
// has padding up to the account type byte at offset 165 (Mint = 1).
export function readOutputMint(account: { owner: PublicKey; data: Uint8Array } | null) {
  requireMatch(account)
  const { owner: program, data } = account
  requireMatch(program.equals(SPL) || program.equals(EXTENSIONS))
  requireMatch(data.length === 82 || (program.equals(EXTENSIONS) && data.length > 165 && data[165] === 1))
  requireMatch(data[45] === 1)
  return { program, decimals: data[44]! }
}
function uint(data: Uint8Array, offset: number, length: number) {
  requireMatch(data.length >= offset + length)
  let n = 0n
  for (let i = offset + length - 1; i >= offset; i--) n = (n << 8n) + BigInt(data[i]!)
  return n
}
export function parseOrder(order: Order, intent: Intent) {
  requireMatch(
    isMint(intent.output) && intent.output !== SOL && Number.isSafeInteger(intent.amount) && intent.amount > 0,
  )
  requireMatch(order.taker === intent.owner && order.inputMint === SOL && order.outputMint === intent.output)
  requireMatch(order.router === 'metis' && order.swapMode === 'ExactIn' && order.slippageBps === SLIPPAGE)
  requireMatch(
    order.inAmount === String(intent.amount) &&
      /^\d{1,20}$/.test(order.outAmount) &&
      /^\d{1,20}$/.test(order.otherAmountThreshold),
  )
  const out = BigInt(order.outAmount),
    min = BigInt(order.otherAmountThreshold)
  requireMatch(min > 0n && min === (out * BigInt(10_000 - SLIPPAGE)) / 10_000n)
  requireMatch(order.transaction && order.requestId && Number.isSafeInteger(Number(order.lastValidBlockHeight)))
  requireMatch(
    [order.feeBps, order.signatureFeeLamports, order.prioritizationFeeLamports, order.rentFeeLamports].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    ),
  )
  const tx = VersionedTransaction.deserialize(Buffer.from(order.transaction, 'base64'))
  requireMatch(
    tx.version === 0 &&
      tx.message.header.numRequiredSignatures === 1 &&
      tx.message.staticAccountKeys[0]?.toBase58() === intent.owner &&
      tx.signatures[0]?.every((v) => v === 0),
  )
  return tx
}

// Limit the signing surface to exact-in Metis V2 SOL routes. Reject unfamiliar
// programs, instruction versions, extra SOL transfers or a different output ATA.
export function verifyRoute(
  order: Order,
  intent: Intent,
  lookups: AddressLookupTableAccount[],
  outputProgram: PublicKey,
) {
  const tx = parseOrder(order, intent)
  requireMatch(outputProgram.equals(SPL) || outputProgram.equals(EXTENSIONS))
  const owner = new PublicKey(intent.owner),
    output = new PublicKey(intent.output)
  const inputAta = tokenAccount(owner, WSOL)
  const keys = tx.message.getAccountKeys({ addressLookupTableAccounts: lookups })
  let swaps = 0,
    transfers = 0,
    limit = 0n,
    priority = 0n
  for (const ix of tx.message.compiledInstructions) {
    const program = keys.get(ix.programIdIndex)
    const at = (n: number) => keys.get(ix.accountKeyIndexes[n] ?? -1)
    const d = ix.data
    if (program?.equals(ComputeBudgetProgram.programId)) {
      if (d[0] === 2 && d.length === 5) limit = uint(d, 1, 4)
      else if (d[0] === 3 && d.length === 9) priority = uint(d, 1, 8)
      else requireMatch(false)
    } else if (program?.equals(ATA)) {
      requireMatch(d.length === 1 && d[0] === 1 && at(0)?.equals(owner) && at(2)?.equals(owner))
      const programKey = at(5),
        mint = at(3)
      requireMatch(programKey && (programKey.equals(SPL) || programKey.equals(EXTENSIONS)) && mint)
      requireMatch(at(1)?.equals(tokenAccount(owner, mint, programKey)) && at(4)?.equals(SystemProgram.programId))
      requireMatch(
        (mint.equals(WSOL) && programKey.equals(SPL)) || (mint.equals(output) && programKey.equals(outputProgram)),
      )
    } else if (program?.equals(SystemProgram.programId)) {
      requireMatch(
        at(0)?.equals(owner) &&
          at(1)?.equals(inputAta) &&
          d.length === 12 &&
          uint(d, 0, 4) === 2n &&
          uint(d, 4, 8) === BigInt(intent.amount),
      )
      transfers++
    } else if (program?.equals(SPL)) {
      requireMatch(
        d.length === 1 &&
          at(0)?.equals(inputAta) &&
          (d[0] === 17 || (d[0] === 9 && at(1)?.equals(owner) && at(2)?.equals(owner))),
      )
    } else if (program?.equals(JUP)) {
      const disc = Buffer.from(Array.from(d.slice(0, 8))).toString('hex')
      const shared = disc === 'd19853937cfed8e9' // shared_accounts_route_v2
      requireMatch(shared || disc === 'bb64facc31c4af14') // route_v2
      const offset = shared ? 9 : 8
      requireMatch(uint(d, offset, 8) === BigInt(intent.amount) && uint(d, offset + 8, 8) === BigInt(order.outAmount))
      requireMatch(uint(d, offset + 16, 2) === BigInt(SLIPPAGE) && uint(d, offset + 18, 2) === BigInt(order.feeBps))
      requireMatch(at(shared ? 1 : 0)?.equals(owner) && at(shared ? 2 : 1)?.equals(inputAta))
      requireMatch(at(shared ? 6 : 3)?.equals(WSOL) && at(shared ? 7 : 4)?.equals(output))
      const dest = at(shared ? 5 : 2)
      requireMatch(dest?.equals(tokenAccount(owner, output, outputProgram)))
      swaps++
    } else requireMatch(false)
  }
  requireMatch(swaps === 1 && transfers === 1 && limit > 0n && limit <= 1400000n)
  requireMatch((priority * limit + 999999n) / 1000000n <= BigInt(order.prioritizationFeeLamports) + 1n)
  return tx
}

export function verifySigned(signed: VersionedTransaction, expected: Uint8Array, owner: string) {
  const bytes = signed.message.serialize()
  const signature = signed.signatures[0]
  if (
    !signature ||
    bytes.length !== expected.length ||
    !bytes.every((v, i) => v === expected[i]) ||
    !nacl.sign.detached.verify(bytes, signature, new PublicKey(owner).toBytes())
  ) {
    throw new Error('The signed transaction does not match the review. Nothing was submitted.')
  }
}
