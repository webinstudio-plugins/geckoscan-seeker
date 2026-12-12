// Generated with node tools/companion.mjs. Edit the shared sources instead.

// shared/tokens.ts
var SOL = "So11111111111111111111111111111111111111112";
var SKR = "SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3";
var USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
var featured = [
  { symbol: "SKR", name: "Seeker", mint: SKR, id: "seeker", decimals: 6 },
  { symbol: "SOL", name: "Solana", mint: SOL, id: "solana", decimals: 9 },
  { symbol: "BONK", name: "Bonk", mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", id: "bonk", decimals: 5 },
  {
    symbol: "JUP",
    name: "Jupiter",
    mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
    id: "jupiter-exchange-solana",
    decimals: 6
  },
  {
    symbol: "WIF",
    name: "dogwifhat",
    mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
    id: "dogwifcoin",
    decimals: 6
  },
  { symbol: "USDC", name: "USD Coin", mint: USDC, id: "usd-coin", decimals: 6 }
];
function isMint(s) {
  if (typeof s !== "string" || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)) return false;
  const digits = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let bytes = s.match(/^1*/)?.[0].length ?? 0;
  let n = 0n;
  for (const c of s) n = n * 58n + BigInt(digits.indexOf(c));
  while (n > 0n) {
    bytes++;
    n >>= 8n;
  }
  return bytes === 32;
}

// app/src/format.ts
function price(n, signed = false) {
  if (n === null || !Number.isFinite(n)) return "\u2014";
  const abs = Math.abs(n);
  const prefix = n < 0 ? "\u2212" : signed && n > 0 ? "+" : "";
  if (abs > 0 && abs < 1e-9) return prefix + "$" + abs.toExponential(3);
  const decimals = abs >= 1 || abs === 0 ? 2 : Math.min(12, Math.max(4, Math.ceil(-Math.log10(abs)) + 3));
  return prefix + "$" + abs.toLocaleString("en-US", { maximumFractionDigits: decimals, minimumFractionDigits: 2 });
}
function compact(n, usd = true) {
  if (n === null || !Number.isFinite(n)) return "\u2014";
  const abs = Math.abs(n);
  const unit = abs >= 1e9 ? [1e9, "B"] : abs >= 1e6 ? [1e6, "M"] : abs >= 1e3 ? [1e3, "K"] : [1, ""];
  return (n < 0 ? "\u2212" : "") + (usd ? "$" : "") + (abs / unit[0]).toLocaleString("en-US", { maximumFractionDigits: unit[0] === 1 ? 0 : 2 }) + unit[1];
}
function percent(n, change = false) {
  if (n === null || !Number.isFinite(n)) return "\u2014";
  return (n < 0 ? "\u2212" : change && n > 0 ? "+" : "") + Math.abs(n).toFixed(change ? 2 : 1) + "%";
}
function age(timestamp, now = Date.now()) {
  if (timestamp === null || timestamp > now + 6e4) return "\u2014";
  const seconds = Math.max(0, (now - timestamp) / 1e3);
  if (seconds < 60) return "<1m";
  if (seconds < 3600) return Math.floor(seconds / 60) + "m";
  if (seconds < 86400) return Math.floor(seconds / 3600) + "h";
  return Math.floor(seconds / 86400).toLocaleString("en-US") + "d";
}
var capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
export {
  SKR,
  age,
  capital,
  compact,
  featured,
  isMint,
  percent,
  price
};
