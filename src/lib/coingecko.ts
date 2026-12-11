import type { RawWalletTrade, TokenMeta } from "./types";

// Wallet endpoints are Analyst plan and above, so they only exist on the Pro base URL.
// https://docs.coingecko.com/reference/wallet-trades
const PRO_BASE = "https://pro-api.coingecko.com/api/v3";
const NETWORK = "solana";
const MAX_WINDOW_DAYS = 30; // documented limit for from/to on wallet trades
const DAY_MS = 86_400_000;

export function proKey(): string | null {
  const k = process.env.COINGECKO_PRO_API_KEY?.trim();
  return k ? k : null;
}

export class CoinGeckoError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function cg<T>(path: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
  const key = proKey();
  if (!key) throw new CoinGeckoError("COINGECKO_PRO_API_KEY is not set", 500);
  const url = new URL(PRO_BASE + path);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, String(v));

  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: { accept: "application/json", "x-cg-pro-api-key": key } });
    if (res.status === 429 && attempt < 3) {
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
      continue;
    }
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new CoinGeckoError(`CoinGecko ${res.status} on ${path}: ${body.slice(0, 300)}`, res.status);
    }
    return (await res.json()) as T;
  }
}

/** Splits [from, to) into windows of at most 30 days, the documented maximum per request. */
export function dateWindows(from: Date, to: Date): Array<[Date, Date]> {
  const out: Array<[Date, Date]> = [];
  let start = from.getTime();
  while (start < to.getTime()) {
    const end = Math.min(start + MAX_WINDOW_DAYS * DAY_MS, to.getTime());
    out.push([new Date(start), new Date(end)]);
    start = end;
  }
  return out;
}

const unix = (d: Date) => Math.floor(d.getTime() / 1000);

/** Every trade for a wallet between two dates, walking 30-day windows and cursor pages. */
export async function fetchWalletTrades(wallet: string, from: Date, to: Date): Promise<RawWalletTrade[]> {
  const all: RawWalletTrade[] = [];
  for (const [wFrom, wTo] of dateWindows(from, to)) {
    let cursor: string | undefined;
    do {
      const page = await cg<{ data: RawWalletTrade[]; meta?: { next_cursor?: string | null } }>(
        `/onchain/networks/${NETWORK}/wallets/${wallet}/trades`,
        { from: unix(wFrom), to: unix(wTo), per_page: 300, cursor },
      );
      all.push(...page.data);
      cursor = page.meta?.next_cursor ?? undefined;
    } while (cursor);
  }
  // windows share their edges, so drop duplicates
  const seen = new Set<string>();
  return all.filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)));
}

function chunks<T>(xs: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
}

export interface TokenPrice {
  priceUsd: number | null;
  reserveUsd: number | null;
}

/** Current USD price and pool liquidity per token, from onchain simple price. */
export async function fetchTokenPrices(addresses: string[]): Promise<Record<string, TokenPrice>> {
  const out: Record<string, TokenPrice> = {};
  for (const batch of chunks(addresses, 100)) {
    const res = await cg<{
      data: { attributes: { token_prices: Record<string, string | null>; total_reserve_in_usd?: Record<string, string | null> } };
    }>(`/onchain/simple/networks/${NETWORK}/token_price/${batch.join(",")}`, { include_total_reserve_in_usd: "true" });
    const a = res.data.attributes;
    for (const addr of batch) {
      const p = a.token_prices[addr];
      const r = a.total_reserve_in_usd?.[addr];
      out[addr] = { priceUsd: p == null ? null : Number(p), reserveUsd: r == null ? null : Number(r) };
    }
  }
  return out;
}

export interface Holding {
  address: string;
  amount: number;
  /** exact balance in the token's smallest unit */
  amountRaw: string;
  decimals: number;
  priceUsd: number | null;
  valueUsd: number | null;
  reserveUsd: number | null;
}

const WSOL = "So11111111111111111111111111111111111111112";

/**
 * What the wallet holds right now, from /onchain/wallets/{address}/balances.
 * Skips holdings worth under `minUsd` (airdropped spam and dust). Native SOL is keyed as wrapped SOL,
 * the address swaps use.
 */
export async function fetchHoldings(wallet: string, minUsd = 1): Promise<Holding[]> {
  const out: Holding[] = [];
  for (let page = 1; page <= 10; page++) {
    const res = await cg<{
      data: {
        attributes: {
          balances: Array<{
            address: string;
            token_type: string;
            balance: string | null;
            balance_raw: string;
            decimals: number;
            price_usd: string | null;
            value_usd: string | null;
            total_reserve_in_usd: string | null;
          }>;
        };
      };
    }>(`/onchain/wallets/${wallet}/balances`, { networks: NETWORK, value_usd_min: minUsd, per_page: 100, page });
    const rows = res.data.attributes.balances;
    for (const b of rows) {
      const amount = b.balance != null ? Number(b.balance) : Number(b.balance_raw) / 10 ** b.decimals;
      const address = b.token_type === "native" ? WSOL : b.address;
      const prev = out.find((h) => h.address === address); // native SOL and wSOL merge
      const valueUsd = b.value_usd == null ? null : Number(b.value_usd);
      if (prev) {
        prev.amount += amount;
        prev.amountRaw = (BigInt(prev.amountRaw) + BigInt(b.balance_raw)).toString();
        prev.valueUsd = prev.valueUsd == null || valueUsd == null ? null : prev.valueUsd + valueUsd;
        continue;
      }
      out.push({
        address,
        amount,
        amountRaw: b.balance_raw,
        decimals: b.decimals,
        priceUsd: b.price_usd == null ? null : Number(b.price_usd),
        valueUsd,
        reserveUsd: b.total_reserve_in_usd == null ? null : Number(b.total_reserve_in_usd),
      });
    }
    if (rows.length < 100) break;
  }
  return out;
}

/**
 * Names, symbols and whether CoinGecko lists the token on its main site.
 * Uses /onchain/networks/{network}/tokens/multi/{addresses}.
 * TODO(key): confirm the per-request address limit on the Analyst plan; 30 is the conservative value.
 */
export async function fetchTokenMeta(addresses: string[]): Promise<Record<string, TokenMeta>> {
  const out: Record<string, TokenMeta> = {};
  for (const batch of chunks(addresses, 30)) {
    const res = await cg<{
      data: Array<{ attributes: { address: string; name: string; symbol: string; coingecko_coin_id: string | null; image_url?: string | null } }>;
    }>(`/onchain/networks/${NETWORK}/tokens/multi/${batch.join(",")}`);
    for (const t of res.data) {
      out[t.attributes.address] = {
        address: t.attributes.address,
        name: t.attributes.name,
        symbol: t.attributes.symbol,
        coingeckoCoinId: t.attributes.coingecko_coin_id ?? null,
        // CoinGecko returns "missing.png" when a token has no logo
        imageUrl: t.attributes.image_url && t.attributes.image_url.startsWith("https://") ? t.attributes.image_url : null,
      };
    }
  }
  return out;
}
