import { execFileSync } from 'node:child_process'
import { globSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { unzipSync } from 'fflate'

const cwd = fileURLToPath(new URL('../', import.meta.url))
const key = process.env.COINGECKO_PRO_API_KEY
// The optional exact-match value stays in this Node process, including when
// git reads the object database for the history inspection.
delete process.env.COINGECKO_PRO_API_KEY
const git = (...args) => execFileSync('git', args, { cwd, maxBuffer: 96 * 1024 * 1024 })
const sensitiveNames =
  /(?:^|\/)(?:\.env(?:\..*)?|\.dev\.vars.*|.*\.(?:keystore|jks|p12|pem|key)|google-services\.json)$/i
const rules = [
  /\bCG-[A-Za-z0-9_-]{16,}/,
  /\bgh[pousr]_[a-zA-Z0-9]{32,}/,
  /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/,
  /(?:COINGECKO_PRO_API_KEY|x-cg-pro-api-key)\s*[:=]\s*["']?[\w-]{16,}/i,
]
const secrets = key
  ? [Buffer.from(key), Buffer.from(key, 'utf16le'), Buffer.from(Buffer.from(key).toString('base64'))]
  : []
let count = 0
function check(name, bytes, client = false) {
  count++
  const data = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (sensitiveNames.test(name) && !name.endsWith('.env.example')) throw new Error('Forbidden file in ' + name)
  if (secrets.some((s) => data.includes(s)) || rules.some((r) => r.test(data.toString('latin1'))))
    throw new Error('Potential credential found in ' + name)
  if (client && /COINGECKO_PRO_API_KEY|x-cg-pro-api-key|pro-api\.coingecko\.com/i.test(data.toString('latin1'))) {
    throw new Error('Server-only configuration in ' + name)
  }
}
const clientPath = /^(app|shared|public)\//
const files = git('ls-files', '--cached', '--others', '--exclude-standard', '-z').toString().split('\0').filter(Boolean)
for (const f of files) check(f, readFileSync(cwd + f), clientPath.test(f))
// CNG output is intentionally ignored by Git. Inspect the app-owned generated
// native source too, without reading build caches or the template debug key.
for (const pattern of [
  'app/android/*.{gradle,properties,kts}',
  'app/android/app/*.{gradle,properties,pro,kts}',
  'app/android/app/src/**/*.{xml,json,java,kt,js}',
]) {
  for (const name of globSync(pattern, { cwd })) check(name, readFileSync(cwd + name), true)
}
// Read each unique committed file once, including old versions no longer on disk.
const revs = git('rev-list', '--objects', '--all').toString().trim().split('\n').filter(Boolean)
if (revs.length) {
  const input = revs.map((r) => r.split(' ')[0]).join('\n') + '\n'
  const batch = execFileSync('git', ['cat-file', '--batch'], { cwd, input, maxBuffer: 256 * 1024 * 1024 })
  let pos = 0
  for (const r of revs) {
    const end = batch.indexOf(10, pos)
    const [id, kind, size] = batch.subarray(pos, end).toString().split(' ')
    const name = r.slice(id.length + 1)
    if (kind === 'blob') check(name, batch.subarray(end + 1, end + 1 + Number(size)), clientPath.test(name))
    pos = end + Number(size) + 2
  }
}
for (const file of process.argv.slice(2)) {
  const bytes = readFileSync(file)
  if (file.endsWith('.apk')) {
    const archive = unzipSync(bytes)
    if (!archive['classes.dex'] || !archive['AndroidManifest.xml'] || !archive['assets/index.android.bundle'])
      throw new Error('Expected standalone Android release with bundled JS')
    for (const [entry, data] of Object.entries(archive)) check(entry, data, true)
  } else check(file, bytes, true)
}
console.log(
  'Checked ' +
    count +
    ' files, historical blobs and archive entries. No credential matches.' +
    (key ? ' Exact in-memory match enabled.' : ''),
)
