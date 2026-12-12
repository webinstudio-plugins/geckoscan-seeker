import test from 'node:test'
import assert from 'node:assert/strict'
import { Keypair } from '@solana/web3.js'
import nacl from 'tweetnacl'
import { challenge, verifyProof } from '../src/wallet/proof'
import { SKR } from '../../shared/tokens'

test('verifies the exact scan and wallet for attached and detached MWA messages', () => {
  const account = Keypair.generate()
  const address = account.publicKey.toBase58()
  const message = challenge(address, 'devnet', '0123456789abcdef', SKR)
  const payload = Buffer.from(message)
  const sig = nacl.sign.detached(payload, account.secretKey)
  const attached = Buffer.concat([payload, sig])
  assert.equal(verifyProof(address, message, attached), Buffer.from(sig).toString('base64'))
  assert.equal(verifyProof(address, message, sig), Buffer.from(sig).toString('base64'))
  assert.throws(() => verifyProof(address, message + '!', attached))
  assert.throws(() => verifyProof(address, message.replace('devnet', 'mainnet'), sig))
  assert.throws(() => verifyProof(Keypair.generate().publicKey.toBase58(), message, sig))
  assert.throws(() => challenge(address, 'devnet', 'not a nonce'))
})
