// Sample data, used when no CoinGecko key is configured.
// Every memecoin here is made up, and so is every price. The UI labels it "Sample data".
// It is shaped exactly like CoinGecko's wallet trades response so the same code path parses both.
import type { RawWalletTrade, TokenMeta } from "./types";
import type { TokenPrice } from "./coingecko";

export const SAMPLE_WALLET = "Harvest1111111111111111111111111111111111111";

const pad = (s: string) => (s + "1".repeat(44)).slice(0, 44);
export const WSOL = "So11111111111111111111111111111111111111112";
export const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

interface SampleToken {
  meta: TokenMeta;
  start: number; // USD price on Jan 1
  drift: number; // average daily log return
  vol: number; // daily volatility
  reserveUsd: number;
}

const memes: Array<[string, string, string | null, number, number, number, number]> = [
  // symbol, name, coingecko id (null = not on CoinGecko's main site), start price, drift, vol, liquidity
  ["PUDGE", "Pudge Dog (sample)", "pudge-dog-sample", 0.042, 0.004, 0.07, 2_400_000],
  ["GLORP", "Glorp (sample)", null, 0.0031, -0.006, 0.09, 180_000],
  ["MOONK", "Moonkey (sample)", null, 0.00071, -0.004, 0.11, 95_000],
  ["BRRR", "Printer Go Brrr (sample)", "brrr-sample", 0.19, 0.002, 0.05, 5_100_000],
  ["CHAD", "Chadcoin (sample)", null, 0.012, -0.009, 0.1, 41_000],
  ["SNEK", "Snek (sample)", null, 0.0009, 0.006, 0.12, 330_000],
  ["WAGMI", "Wagmi Cat (sample)", null, 0.055, -0.003, 0.08, 610_000],
  ["RUGGD", "Ruggd (sample)", null, 0.021, -0.02, 0.14, 3_200],
  ["DRIP", "Drip (sample)", null, 0.33, 0.0, 0.06, 760_000], // only ever received by transfer: no known cost
];

const TOKENS: SampleToken[] = [
  {
    meta: { address: WSOL, symbol: "SOL", name: "Wrapped SOL", coingeckoCoinId: "solana" },
    start: 190,
    drift: -0.0005,
    vol: 0.035,
    reserveUsd: 900_000_000,
  },
  {
    meta: { address: USDC, symbol: "USDC", name: "USD Coin", coingeckoCoinId: "usd-coin" },
    start: 1,
    drift: 0,
    vol: 0,
    reserveUsd: 1_500_000_000,
  },
  ...memes.map(([symbol, name, id, start, drift, vol, reserveUsd]) => ({
    meta: { address: pad(`Samp${symbol}`), symbol, name, coingeckoCoinId: id },
    start,
    drift,
    vol,
    reserveUsd,
  })),
];

// small deterministic PRNG (mulberry32) so the sample is identical on every load
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DAY_MS = 86_400_000;
const START = Date.UTC(2026, 0, 1);
const END = Date.UTC(2026, 11, 10);
const DAYS = Math.round((END - START) / DAY_MS) + 1;

function pricePaths(): Map<string, number[]> {
  const r = rng(2026);
  const gauss = () => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());
  const paths = new Map<string, number[]>();
  for (const t of TOKENS) {
    const p = [t.start];
    for (let d = 1; d < DAYS; d++) p.push(p[d - 1] * Math.exp(t.drift + t.vol * gauss()));
    paths.set(t.meta.address, p);
  }
  return paths;
}

let cache: { trades: RawWalletTrade[]; paths: Map<string, number[]> } | null = null;

function build() {
  if (cache) return cache;
  const paths = pricePaths();
  const r = rng(7);
  const trades: RawWalletTrade[] = [];
  const held = new Map<string, number>();
  const memeTokens = TOKENS.slice(2);
  const tradable = memeTokens.filter((t) => t.meta.symbol !== "DRIP");
  const drip = memeTokens.find((t) => t.meta.symbol === "DRIP")!;
  held.set(drip.meta.address, 4000); // arrived by transfer in 2025; never bought in this history

  const push = (day: number, from: SampleToken, fromAmt: number, to: SampleToken, toAmt: number, usd: number, kind: "buy" | "sell") => {
    const i = trades.length;
    const ts = new Date(START + day * DAY_MS + Math.floor(r() * DAY_MS)).toISOString();
    trades.push({
      id: `solana_sample_${i}`,
      type: "trade",
      attributes: {
        pool_address: pad(`Pool${i}`),
        pool_dex: r() < 0.6 ? "raydium" : "orca",
        block_number: 300_000_000 + i * 1000,
        block_timestamp: ts,
        tx_hash: `sample${String(i).padStart(4, "0")}`,
        tx_from_address: SAMPLE_WALLET,
        kind,
        from_token_address: from.meta.address,
        to_token_address: to.meta.address,
        from_token_amount: String(fromAmt),
        to_token_amount: String(toAmt),
        price_from_in_usd: String(usd / fromAmt),
        price_to_in_usd: String(usd / toAmt),
        volume_in_usd: String(usd),
        is_anomalous: false,
      },
    });
  };

  const [sol, usdc] = TOKENS;
  // start the year by buying SOL with USDC, so later SOL sales have a cost basis
  const solStart = paths.get(WSOL)![0];
  push(0, usdc, 15_000, sol, 15_000 / solStart, 15_000, "buy");
  for (let day = 1; day < DAYS; day += 1 + Math.floor(r() * 3)) {
    const t = tradable[Math.floor(r() * tradable.length)];
    const price = paths.get(t.meta.address)![day];
    const solPrice = paths.get(WSOL)![day];
    const have = held.get(t.meta.address) ?? 0;
    const sellIt = have > 0 && r() < 0.45;
    if (sellIt) {
      const amt = have * (r() < 0.5 ? 1 : 0.3 + r() * 0.5);
      const usd = amt * price;
      const toCash = r() < 0.3;
      push(day, t, amt, toCash ? usdc : sol, toCash ? usd : usd / solPrice, usd, "sell");
      held.set(t.meta.address, have - amt);
    } else {
      const usd = 40 + r() * 460;
      const amt = usd / price;
      const withCash = r() < 0.25;
      push(day, withCash ? usdc : sol, withCash ? usd : usd / solPrice, t, amt, usd, "buy");
      held.set(t.meta.address, have + amt);
    }
  }
  // sell part of the transferred-in DRIP: a sale with no known purchase
  const d = 200;
  const dripUsd = 1500 * paths.get(drip.meta.address)![d];
  push(d, drip, 1500, sol, dripUsd / paths.get(WSOL)![d], dripUsd, "sell");

  trades.sort((a, b) => a.attributes.block_timestamp.localeCompare(b.attributes.block_timestamp));
  cache = { trades, paths };
  return cache;
}

export function sampleTrades(from: Date, to: Date): RawWalletTrade[] {
  const f = from.toISOString();
  const t = to.toISOString();
  return build().trades.filter((x) => x.attributes.block_timestamp >= f && x.attributes.block_timestamp < t);
}

export function sampleMeta(): Record<string, TokenMeta> {
  return Object.fromEntries(TOKENS.map((t) => [t.meta.address, t.meta]));
}

export function samplePrices(addresses: string[]): Record<string, TokenPrice> {
  const { paths } = build();
  const out: Record<string, TokenPrice> = {};
  for (const a of addresses) {
    const p = paths.get(a);
    const tok = TOKENS.find((t) => t.meta.address === a);
    out[a] = { priceUsd: p ? p[p.length - 1] : null, reserveUsd: tok ? tok.reserveUsd : null };
  }
  return out;
}

export const sampleHistoryEnd = new Date(END + DAY_MS);
