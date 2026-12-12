// Reproduce the deployable files with the locked tools/ and proxy/ dependencies.
import { createRequire } from 'node:module'
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import QRCode from 'qrcode'
import { SKR } from '../shared/tokens.ts'

const { build } = createRequire(new URL('../proxy/package.json', import.meta.url))('esbuild')
const root = new URL('../', import.meta.url)
const check = process.argv.includes('--check')
const file = (name) => new URL(name, root)
const read = (name) => readFile(file(name))

async function emit(name, content) {
  const bytes = Buffer.from(content)
  if (check) {
    if (!(await read(name)).equals(bytes)) throw new Error('Stale ' + name + '. Run node tools/companion.mjs.')
  } else await writeFile(file(name), bytes)
}

const absWorkingDir = fileURLToPath(root)
const bundle = async (name, config) => {
  const result = await build({
    absWorkingDir,
    bundle: true,
    format: 'esm',
    write: false,
    ...config,
  })
  await emit(name, result.outputFiles[0].contents)
}
await bundle('api/handler.mjs', { entryPoints: ['api/index.ts'], platform: 'node', target: 'node24' })
await bundle('public/shared.js', {
  platform: 'browser',
  target: 'es2022',
  banner: { js: '// Generated with node tools/companion.mjs. Edit the shared sources instead.' },
  stdin: {
    contents: [
      "export { SKR, featured, isMint } from './shared/tokens.ts'",
      "export { price, compact, percent, age, capital } from './app/src/format.ts'",
    ].join('\n'),
    resolveDir: absWorkingDir,
  },
})

for (const name of ['scan', 'report', 'alerts', 'wallet']) {
  const screenshot = 'screenshots/android-' + name + '.png'
  await emit('public/' + screenshot, await read('docs/' + screenshot))
}

let html = (await read('public/index.html')).toString()
const apk = html.match(
  /href="(https:\/\/github\.com\/webinstudio-plugins\/geckoscan-seeker\/releases\/download\/v[\d.]+\/geckoscan-seeker-release\.apk)"/,
)?.[1]
if (!apk) throw new Error('Expected the release link in the companion')
for (const [id, payload] of Object.entries({ apk, skr: SKR })) {
  const qr = await QRCode.toString(payload, { type: 'svg', errorCorrectionLevel: 'M', margin: 4 })
  const start = '<!-- qr:' + id + ' -->'
  const end = '<!-- /qr:' + id + ' -->'
  if (!html.includes(start) || !html.includes(end)) throw new Error('Missing QR code container for ' + id)
  html = html.replace(new RegExp(start + '[\\s\\S]*?' + end), start + qr.trim() + end)
}
await emit('public/index.html', html)
console.log(
  check ? 'Companion files match their sources.' : 'Built the handler, browser helpers, QR codes and gallery.',
)
