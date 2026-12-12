const { withAndroidManifest, withDangerousMod, withAppBuildGradle } = require('expo/config-plugins')
const { mkdir, writeFile, readFile, appendFile } = require('node:fs/promises')
const path = require('node:path')

module.exports = function withAndroid(config) {
  const origins = {
    EXPO_PUBLIC_DAPP_ORIGIN: process.env.EXPO_PUBLIC_DAPP_ORIGIN,
    EXPO_PUBLIC_PROXY_URL: process.env.EXPO_PUBLIC_PROXY_URL,
  }
  for (const [name, value] of Object.entries(origins)) {
    if (value && !/^https:\/\/[a-z0-9][a-z0-9.-]*[a-z0-9](?::\d{1,5})?$/i.test(value))
      throw new Error(name + ' must be an HTTPS origin without credentials, path or query.')
  }
  withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest
    const app = manifest.application[0]
    app.$['android:networkSecurityConfig'] = '@xml/geckoscan_network'
    app.$['android:allowBackup'] = 'false'
    manifest.queries ??= [{}]
    manifest.queries[0].intent ??= []
    manifest.queries[0].intent.push({
      action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
      category: [{ $: { 'android:name': 'android.intent.category.BROWSABLE' } }],
      data: [{ $: { 'android:scheme': 'solana-wallet' } }],
    })
    return mod
  })
  // Keep MWA loopback WebSockets and USB development available, while enforcing HTTPS off-device.
  withDangerousMod(config, [
    'android',
    async (mod) => {
      // WorkManager 2.9.x uses reflection. AGP 9's R8 full mode removes constructors
      // unless the member itself is kept. See expo/expo#51337.
      const proguard = path.join(mod.modRequest.platformProjectRoot, 'app/proguard-rules.pro')
      if (!(await readFile(proguard, 'utf8')).includes('# GeckoScan WorkManager')) {
        await appendFile(
          proguard,
          `
# GeckoScan WorkManager
-keep class * extends androidx.room.RoomDatabase { <init>(); }
-keep class * extends androidx.work.InputMerger { <init>(); }
-keep class * extends androidx.work.ListenableWorker { <init>(android.content.Context, androidx.work.WorkerParameters); }
`,
        )
      }
      const folder = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res/xml')
      await mkdir(folder, { recursive: true })
      await writeFile(
        path.join(folder, 'geckoscan_network.xml'),
        `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false" />
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="false">localhost</domain>
    <domain includeSubdomains="false">127.0.0.1</domain>
  </domain-config>
</network-security-config>
`,
      )
      return mod
    },
  ])
  return withAppBuildGradle(config, (mod) => {
    const original = mod.modResults.contents
    const updated = original
      .replace(
        /signingConfigs\s*\{/,
        `signingConfigs {
        if (System.getenv("GECKO_KEYSTORE")) {
            gecko {
                storeFile file(System.getenv("GECKO_KEYSTORE"))
                storePassword System.getenv("GECKO_SIGNING_PASSWORD")
                keyAlias "geckoscan"
                keyPassword System.getenv("GECKO_SIGNING_PASSWORD")
            }
        }`,
      )
      .replace(
        /(release\s*\{[^{}]*?)signingConfig signingConfigs.debug/,
        '$1signingConfig System.getenv("GECKO_KEYSTORE") ? signingConfigs.gecko : signingConfigs.debug',
      )
    if (!updated.includes('signingConfigs.gecko'))
      throw new Error('Unexpected Expo Gradle template. Review release signing.')
    mod.modResults.contents = updated
    return mod
  })
}
