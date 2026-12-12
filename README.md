# GeckoScan Seeker

Native Android token scanner and Solana wallet checks for the Long Tail Seeker Mobile Apps track. Under active development. Only APKs that pass the Android emulator and Fake Wallet checks are eligible for publication.

The official [Solana Mobile Expo Web3.js minimal template](https://github.com/solana-mobile/templates/tree/44efac78c3391a896c84e4521917995bc7f057cf/mobile/expo-web3js-minimal) is preserved in the first commit. Run `npm ci` in `app`, `proxy` and `tools` on Node 24. Run `npm start` in `proxy` and use `npm run android` in `app` with a local Android toolchain.

[Powered by CoinGecko API](https://www.coingecko.com/en/api). Server credentials belong only on the proxy. Never pass any key to Expo.
