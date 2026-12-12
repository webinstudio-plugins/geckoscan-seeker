export function assetLinks(fingerprint: string) {
  const hex = fingerprint.trim().replaceAll(':', '').toUpperCase()
  if (!/^[A-F0-9]{64}$/.test(hex)) throw new Error('Invalid Android certificate fingerprint')
  return [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: 'com.webinstudio.geckoscan',
        sha256_cert_fingerprints: [hex.match(/../g)!.join(':')],
      },
    },
  ]
}
