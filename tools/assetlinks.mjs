import { assetLinks } from '../proxy/src/assetlinks.ts'

// Public SHA-256 certificate fingerprint from keytool, never the signing key.
process.stdout.write(JSON.stringify(assetLinks(process.argv[2] ?? ''), null, 2) + '\n')
