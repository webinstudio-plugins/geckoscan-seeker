import { strict as assert } from 'node:assert'
import { createPublicKey, verify } from 'node:crypto'
import test from 'node:test'
import { PublicKey } from '@solana/web3.js'
import { SKR, SOL } from '../../shared/tokens'
import { challenge, verifyProof } from '../src/wallet/proof'

// Public, one-time messages transcribed from the Android emulator proof screens.
// These disposable Fake Wallet accounts were used only to sign local checks.
// Each run ID identifies an Android capture, not an onchain transaction.
const captures = [
  {
    run: '48933763962',
    account: 'J8C9orDbEJY5B9QDg2roo8ubQJChbk8ZMfatQu8jKkDe',
    chain: 'devnet',
    nonce: '4a22e55b-e42b-47f3-91b3-bbb42bbf6d7f',
    mint: SKR,
    issued: '2026-12-12T05:18:59.433Z',
    signature: 'gxYAlLDvXIICQ2FSMILNjZCMgLIpkYyzs15Gd7lBMBjj4WWWfAD/DN7Ck/yzc9R/rDpWO1/GOI8soD/0jznVAA==',
  },
  {
    run: '48914731490',
    account: '285DdotXYVHVsopjWoeDpsWevmiZifUNM1DtNihjJ4FZ',
    chain: 'devnet',
    nonce: '09543878-f7a7-4285-9306-a36ef4e5a76c',
    mint: SKR,
    issued: '2026-12-12T01:58:57.965Z',
    signature: 'mDUlr3Ii2XwG9MrVYeD1UyjYoUsD4IEADPfedNFjyuR/Fyk5nmGPeBdGK7fOgD9UB+Q1x4gO6HNDhXf5bGZ8BA==',
  },
  {
    run: '48915896396',
    account: 'GNGGgntrXKEKEd8j7JW36oXYwcGX2zV3i8uMdZ39N8GB',
    chain: 'mainnet',
    nonce: 'ccf5011a-b1bb-442f-a605-25baf337d281',
    mint: undefined,
    issued: '2026-12-12T01:58:30.336Z',
    signature: 'Kj5/CiNlNkT2VBNS06fTQJJxIWg0qe02+2YiYng/8VmiG0xTIzfrfLMU4qJpdAtsM1bydHkf/+6HIgwQpTwhAg==',
  },
] as const

for (const { run, account, chain, nonce, mint, issued, signature } of captures) {
  test('rechecks the Android ' + chain + ' signature from Actions run ' + run + ' with Node and NaCl', () => {
    const message = challenge(account, chain, nonce, mint, Date.parse(issued))
    const bytes = Buffer.from(signature, 'base64')
    const x = new PublicKey(account).toBuffer().toString('base64url')
    const wallet = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x }, format: 'jwk' })
    const authentic = (text: string) => verify(null, Buffer.from(text, 'utf8'), wallet, bytes)
    assert.equal(authentic(message), true)
    assert.equal(verifyProof(account, message, bytes), signature)
    for (const altered of [
      message.replace(nonce, '00000000-0000-0000-0000-000000000000'),
      message.replace('solana:' + chain, 'solana:testnet'),
      message.replace(issued, '1970-01-01T00:00:00.000Z'),
      mint ? message.replace(mint, SOL) : message + '\nScanned Solana mainnet mint ' + SOL,
    ]) {
      assert.equal(authentic(altered), false)
      assert.throws(() => verifyProof(account, altered, bytes), /Signature verification failed/)
    }
  })
}
