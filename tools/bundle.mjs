import { readFileSync, globSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../.work/android-audit/', import.meta.url))
const maps = globSync('**/*.hbc.map', { cwd: root })
if (maps.length !== 1) throw new Error('Expected one Android Hermes source map. Run the app bundle check again.')
const { sources } = JSON.parse(readFileSync(root + maps[0], 'utf8'))
const paths = sources.map((s) => s.replaceAll('\\', '/'))
const required = [
  '@solana-mobile/mobile-wallet-adapter-protocol-web3js/lib/esm/index.native.js',
  '@solana/web3.js/lib/index.native.js',
  'expo-camera/',
  'expo-clipboard/',
  'expo-haptics/',
  'expo-notifications/',
  'expo-background-task/',
  'expo-task-manager/',
  'shared/market.ts',
  'shared/risk.ts',
]
for (const name of required) {
  if (!paths.some((s) => s.includes('/' + name))) throw new Error('Missing Android integration: ' + name)
}
const blocked = ['proxy/src/', 'api/index.ts', 'react-native-webview/', 'css-what/', 'stream-json/', 'minimatch/']
for (const name of blocked) {
  if (paths.some((s) => s.includes('/' + name))) throw new Error('Review unexpected Android module: ' + name)
}
console.log(
  'Reviewed ' + paths.length + ' Android sources. Native integrations present. No server or blocked packages found.',
)
