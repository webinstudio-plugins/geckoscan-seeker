// Public release certificate, independently extracted from the signed v1.1.0 APK.
// This is different from the downloadable file's SHA-256.
export const signer = 'FB:CA:05:9B:C3:39:31:08:0B:19:1A:EF:64:4B:63:9A:25:0D:A7:A2:AB:3B:79:25:9A:07:9F:52:46:3E:20:48'

export function matchesRelease(payload) {
  return (
    Array.isArray(payload) &&
    payload.some((statement) => {
      const target = statement?.target
      return (
        Array.isArray(statement?.relation) &&
        statement.relation.includes('delegate_permission/common.handle_all_urls') &&
        target?.namespace === 'android_app' &&
        target.package_name === 'com.webinstudio.geckoscan' &&
        Array.isArray(target.sha256_cert_fingerprints) &&
        target.sha256_cert_fingerprints.includes(signer)
      )
    })
  )
}

export async function getJson(path) {
  const res = await fetch(path, {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(24000),
  })
  if (res.status !== 200 || !res.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    throw Object.assign(new Error('Expected a JSON response.'), { status: res.status })
  }
  return res.json()
}

export function initVerification() {
  const el = (id) => document.getElementById(id)
  const dialog = el('verifier')
  const btn = el('recheck')
  const checks = [
    { id: 'pro', path: '/health', test: (v) => v?.ok === true && v.source === 'pro', success: 'LIVE' },
    { id: 'links', path: '/.well-known/assetlinks.json', test: matchesRelease, success: 'SHA-256 VERIFIED' },
  ]

  async function run({ id, path, test, success }) {
    const status = el(id + '-status')
    const badge = status.querySelector('strong')
    const result = el(id + '-result')
    const output = el(id + '-json')
    delete status.dataset.ok
    badge.textContent = 'CHECKING'
    result.className = ''
    result.textContent = 'Checking…'
    output.textContent = 'Requesting ' + path
    try {
      const value = await getJson(path)
      const ok = test(value)
      output.textContent = JSON.stringify(value, null, 2)
      status.dataset.ok = String(ok)
      badge.textContent = ok ? success : id === 'pro' && value?.source === 'public' ? 'PUBLIC' : 'UNVERIFIED'
      result.className = ok ? 'positive' : 'caution'
      result.textContent = ok ? '200 · ' + (id === 'pro' ? 'Pro' : 'Match') : '200 · Mismatch'
    } catch (error) {
      status.dataset.ok = 'false'
      badge.textContent = 'UNAVAILABLE'
      result.className = 'caution'
      result.textContent = error.status ? 'HTTP ' + error.status : 'Request failed'
      output.textContent = 'No valid JSON received. Run the checks again.'
    }
  }

  async function verify() {
    if (btn.disabled) return
    btn.disabled = true
    el('check-time').textContent = 'Checking both endpoints…'
    await Promise.all(checks.map(run))
    el('check-time').textContent = 'Checked ' + new Date().toISOString().slice(11, 19) + ' UTC'
    btn.disabled = false
  }
  for (const opener of document.querySelectorAll('[data-verify]')) {
    opener.addEventListener('click', () => {
      dialog.showModal()
      verify()
    })
  }
  btn.addEventListener('click', verify)
  verify()
}
