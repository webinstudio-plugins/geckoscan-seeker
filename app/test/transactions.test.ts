import test from 'node:test'
import assert from 'node:assert/strict'
import {
  ComputeBudgetProgram,
  Keypair,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from '@solana/web3.js'
import { SKR, SOL } from '../../shared/tokens'
import { EXTENSIONS, SPL } from '../src/wallet/portfolio'
import {
  buildDevnetWrap,
  lamports,
  readOutputMint,
  tokenAccount,
  verifyRoute,
  verifySigned,
  type Order,
} from '../src/wallet/transactions'

const payer = Keypair.generate()
const blockhash = Keypair.generate().publicKey.toBase58()
const owner = payer.publicKey
const amount = 10_000_000
const intent = { owner: owner.toBase58(), amount, output: SKR }
const wsol = tokenAccount(owner, new PublicKey(SOL))
const dest = tokenAccount(owner, new PublicKey(SKR))

test('integer SOL conversion avoids floats and rejects imprecise or negative amounts', () => {
  assert.equal(lamports('.000000001'), 1)
  assert.equal(lamports('1.000000001'), 1000000001)
  for (const n of ['0', '-1', '1e-5', '1.0000000001', '0x1', '99999999']) assert.throws(() => lamports(n))
})
test('devnet builder only creates the owner ATA, funds it and syncs wrapped SOL', () => {
  const tx = buildDevnetWrap(owner, amount, blockhash)
  const { instructions } = TransactionMessage.decompile(tx.message)
  assert.equal(instructions.length, 3)
  assert.equal(instructions[0]!.data[0], 1)
  assert.ok(instructions[0]!.keys[1]!.pubkey.equals(wsol))
  assert.ok(instructions[1]!.programId.equals(SystemProgram.programId))
  assert.ok(instructions[1]!.keys[1]!.pubkey.equals(wsol))
  assert.ok(instructions[2]!.programId.equals(SPL))
  assert.equal(instructions[2]!.data[0], 17)
  const bytes = tx.message.serialize()
  assert.throws(() => verifySigned(tx, bytes, intent.owner))
  tx.sign([payer])
  verifySigned(tx, bytes, intent.owner)
  assert.throws(() => verifySigned(tx, bytes.slice(1), intent.owner))
  assert.throws(() => verifySigned(tx, bytes, SKR))
})
function syntheticOrder(receiver = dest, extra = false) {
  const data = Buffer.alloc(34)
  Buffer.from('bb64facc31c4af14', 'hex').copy(data)
  data.writeBigUInt64LE(BigInt(amount), 8)
  data.writeBigUInt64LE(500000n, 16)
  data.writeUInt16LE(50, 24)
  data.writeUInt16LE(10, 26)
  const instructions = [
    ComputeBudgetProgram.setComputeUnitLimit({ units: 200000 }),
    SystemProgram.transfer({ fromPubkey: owner, toPubkey: wsol, lamports: amount }),
    new TransactionInstruction({
      programId: new PublicKey('JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4'),
      data,
      keys: [owner, wsol, receiver, new PublicKey(SOL), new PublicKey(SKR)].map((pubkey, i) => ({
        pubkey,
        isSigner: i === 0,
        isWritable: i < 3,
      })),
    }),
  ]
  if (extra) instructions.push(SystemProgram.transfer({ fromPubkey: owner, toPubkey: dest, lamports: 25 }))
  const message = new TransactionMessage({
    instructions,
    payerKey: owner,
    recentBlockhash: blockhash,
  }).compileToV0Message()
  const transaction = Buffer.from(new VersionedTransaction(message).serialize()).toString('base64')
  return {
    transaction,
    inputMint: SOL,
    outputMint: SKR,
    inAmount: String(amount),
    outAmount: '500000',
    otherAmountThreshold: '497500',
    taker: intent.owner,
    router: 'metis',
    swapMode: 'ExactIn',
    slippageBps: 50,
    feeBps: 10,
    requestId: 'test',
    signatureFeeLamports: 5000,
    prioritizationFeeLamports: 0,
    rentFeeLamports: 0,
    lastValidBlockHeight: '120000',
  } satisfies Order
}
test('uses initialized onchain mint decimals and rejects non-mint accounts', () => {
  const data = Buffer.alloc(82)
  data[44] = 6
  assert.throws(() => readOutputMint({ owner: SPL, data }))
  data[45] = 1
  assert.equal(readOutputMint({ owner: SPL, data }).decimals, 6)
  assert.throws(() => readOutputMint({ owner: SystemProgram.programId, data }))
  const extended = Buffer.concat([data, Buffer.alloc(160)])
  extended[165] = 2
  assert.throws(() => readOutputMint({ owner: EXTENSIONS, data: extended }))
  extended[165] = 1
  assert.ok(readOutputMint({ owner: EXTENSIONS, data: extended }).program.equals(EXTENSIONS))
  assert.throws(() => readOutputMint({ owner: SPL, data: extended }))
})
test('only accepts the reviewed route, signer, exact input, output, fees and slippage', () => {
  const order = syntheticOrder()
  assert.equal(verifyRoute(order, intent, [], SPL).signatures.length, 1)
  assert.throws(() => verifyRoute(order, intent, [], EXTENSIONS))
  for (const changed of [
    { taker: SKR },
    { inAmount: '1' },
    { outAmount: '500001' },
    { outputMint: SOL },
    { slippageBps: 5000 },
    { feeBps: 100 },
    { otherAmountThreshold: '5' },
    { otherAmountThreshold: order.outAmount },
    syntheticOrder(Keypair.generate().publicKey),
    syntheticOrder(dest, true),
  ])
    assert.throws(() => verifyRoute({ ...order, ...changed }, intent, [], SPL))
})
