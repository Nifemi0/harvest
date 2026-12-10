import { fetchTokenMeta, fetchTokenPrices, fetchWalletTrades, proKey, type TokenPrice } from "./coingecko";
import { runFifo } from "./fifo";
import { sampleHistoryEnd, sampleMeta, samplePrices, sampleTrades, USDC } from "./sample";
import type { OpenPosition, RawWalletTrade, Report, Swap, TokenMeta } from "./types";

const USDT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
const CASH_LIKE = new Set([USDC, USDT]);
const DUST_USD = 1;

const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export const isSolanaAddress = (s: string) => SOLANA_ADDRESS.test(s);

export function toSwap(t: RawWalletTrade): Swap {
  const a = t.attributes;
  const fromAmount = Number(a.from_token_amount);
  const toAmount = Number(a.to_token_amount);
  let valueUsd = a.volume_in_usd != null ? Number(a.volume_in_usd) : null;
  if (valueUsd == null && a.price_from_in_usd != null) valueUsd = fromAmount * Number(a.price_from_in_usd);
  return {
    txHash: a.tx_hash,
    time: a.block_timestamp,
    dex: a.pool_dex,
    fromToken: a.from_token_address,
    fromAmount,
    toToken: a.to_token_address,
    toAmount,
    valueUsd,
  };
}

export async function buildReport(wallet: string, year: number): Promise<Report> {
  const live = proKey() !== null;
  // History starts Jan 1 of the tax year. Override with HISTORY_START (YYYY-MM-DD) to load earlier buys,
  // once we know how far back CoinGecko's wallet trades go.
  const start = process.env.HISTORY_START?.trim();
  const historyFrom = new Date(start ? `${start}T00:00:00Z` : `${year}-01-01T00:00:00Z`);
  if (Number.isNaN(historyFrom.getTime())) throw new Error("HISTORY_START must be YYYY-MM-DD");
  // CoinGecko rejects a `to` in the future, so stay a minute behind our own clock
  const historyTo = live ? new Date(Date.now() - 60_000) : sampleHistoryEnd;

  const raw = live ? await fetchWalletTrades(wallet, historyFrom, historyTo) : sampleTrades(historyFrom, historyTo);
  const anomalous = raw.filter((t) => t.attributes.is_anomalous).length;
  const swaps = raw.filter((t) => !t.attributes.is_anomalous).map(toSwap);

  const { disposals: allDisposals, open } = runFifo(swaps, CASH_LIKE);
  const yearStart = `${year}-01-01`;
  const yearEnd = `${year + 1}-01-01`;
  const disposals = allDisposals.filter((d) => d.time >= yearStart && d.time < yearEnd).reverse();

  const addresses = [...new Set(swaps.flatMap((s) => [s.fromToken, s.toToken]))];
  const openTokens = [...open.keys()];

  let tokens: Record<string, TokenMeta>;
  let prices: Record<string, TokenPrice>;
  if (live) {
    [tokens, prices] = await Promise.all([fetchTokenMeta(addresses), openTokens.length ? fetchTokenPrices(openTokens) : {}]);
  } else {
    tokens = sampleMeta();
    prices = samplePrices(openTokens);
  }

  const positions: OpenPosition[] = [];
  for (const [token, lots] of open) {
    const amount = lots.reduce((s, l) => s + l.amount, 0);
    const costUsd = lots.reduce((s, l) => s + l.amount * l.costPerUnit, 0);
    const p = prices[token];
    const priceUsd = p?.priceUsd ?? null;
    const valueUsd = priceUsd == null ? null : amount * priceUsd;
    if (valueUsd != null && valueUsd < DUST_USD && costUsd < DUST_USD) continue;
    positions.push({
      token,
      amount,
      costUsd,
      priceUsd,
      valueUsd,
      unrealizedUsd: valueUsd == null ? null : valueUsd - costUsd,
      reserveUsd: p?.reserveUsd ?? null,
    });
  }
  positions.sort((a, b) => (a.unrealizedUsd ?? 0) - (b.unrealizedUsd ?? 0));

  const gains = disposals.map((d) => d.gainUsd ?? 0);
  const realizedGainUsd = gains.filter((g) => g > 0).reduce((a, b) => a + b, 0);
  const realizedLossUsd = gains.filter((g) => g < 0).reduce((a, b) => a + b, 0);
  const netRealizedUsd = realizedGainUsd + realizedLossUsd;
  const losers = positions.filter((p) => (p.unrealizedUsd ?? 0) < 0);
  const harvestableLossUsd = losers.reduce((s, p) => s + (p.unrealizedUsd ?? 0), 0);
  const traded = addresses.filter((a) => !CASH_LIKE.has(a));

  const warnings: string[] = [];
  const missing = disposals.filter((d) => d.unmatchedAmount > 0);
  if (missing.length)
    warnings.push(
      `${missing.length} sale(s) include tokens with no purchase in the loaded history (received by transfer, or bought before ${historyFrom.toISOString().slice(0, 10)}). Their gain is left out until a cost is known.`,
    );
  if (anomalous) warnings.push(`${anomalous} trade(s) CoinGecko flagged as anomalous were left out.`);
  const unpriced = positions.filter((p) => p.priceUsd == null).length;
  if (unpriced) warnings.push(`${unpriced} open position(s) have no current CoinGecko price.`);

  return {
    wallet,
    year,
    source: live ? "coingecko" : "sample",
    generatedAt: new Date().toISOString(),
    historyFrom: historyFrom.toISOString(),
    historyTo: historyTo.toISOString(),
    tokens,
    summary: {
      trades: swaps.length,
      tokensTraded: traded.length,
      longTailTokens: traded.filter((a) => tokens[a] && tokens[a].coingeckoCoinId == null).length,
      realizedGainUsd,
      realizedLossUsd,
      netRealizedUsd,
      disposalsMissingCost: missing.length,
      losingBags: losers.length,
      harvestableLossUsd,
      netAfterHarvestUsd: netRealizedUsd + harvestableLossUsd,
    },
    disposals,
    positions,
    warnings,
  };
}
