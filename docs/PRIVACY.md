# What leaves the phone

GeckoScan Seeker has no app account, analytics service, advertising SDK or remote push server. The app uses the following data to provide its features.

| Action | Data used |
| --- | --- |
| Open the camera | Android and Expo Camera process barcode frames on the device. GeckoScan does not upload or save the frames. |
| Tap Paste | Expo Clipboard reads the current text after the tap. GeckoScan parses supported mint links locally. It does not open a QR destination, submit a payment request or monitor clipboard changes. |
| Inspect a mint or browse markets | The selected server receives the requested public mint, group of mints or market feed. In direct mode GeckoTerminal receives those requests. Token images can load from CoinGecko or GeckoTerminal image hosts. |
| Create an alert | The mint, token symbol, threshold, check times and trigger state are saved to local app storage. Active mints are sent in batches to the selected price service for checks. Notifications are generated on the phone. Android notification history and lock screen settings determine where they appear. |
| Connect a wallet | Mobile Wallet Adapter shares the authorized account and session with the app. The wallet retains the private keys. The app keeps the session token, message proofs and any manually entered cost estimates in memory. |
| Open the portfolio | Solana RPC receives the public address and account lookups. Mainnet token mints are sent for price quotes. Requesting CoinGecko trade PnL explicitly sends the public wallet address to the configured proxy and CoinGecko. |
| Review a swap | A mainnet review sends the public wallet address, token mints and requested amount to Jupiter. A signed order goes to Jupiter only after separate wallet approval. A devnet wrap uses Solana RPC. Submitted transactions may become public blockchain records. |

**Local controls.** Remove individual watches in Alerts. Turn off camera or notification access in Android settings. Disconnect in Wallet to clear the in-memory session and request wallet deauthorization. You can also review connected apps inside your wallet. Clear Android app storage to remove saved rules and the selected data source. Copies in the system clipboard and notification history are managed by Android.

**Server records.** The included proxy keeps short-lived market results, request counters and in-flight requests in memory. It excludes raw wallet history from the response cache. Network providers can receive IP addresses. A proxy operator may log request paths, including public addresses. Use a trusted HTTPS origin and review its hosting configuration before enabling it.

**Web companion.** The [web scanner](https://geckoscan-seeker.vercel.app/) sends the requested public mint and market feed to the same origin. The current mint can appear in the page URL, browser history and shared links. The page reads the clipboard only when you press the paste button. It does not request wallet access, camera permissions, signatures or transfers. Recent fills show the side, USD size and time. Fonts, screenshots, QR codes and token icons load locally. Opening GitHub, YouTube or CoinGecko links takes you to their sites.

**Public support.** Use [GitHub issues](https://github.com/webinstudio-plugins/geckoscan-seeker/issues) for reproducible app problems. Remove private information first. Never share wallet seeds, credentials, or private keys.
