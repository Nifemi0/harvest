import { fetchHoldings, fetchTokenMeta, fetchWalletTrades, proKey, type Holding } from "./coingecko";
import { runFifo } from "./fifo";
import { sampleHistoryEnd, sampleMeta, samplePrices, sampleTrades, USDC } from "./sample";
import type { OpenPosition, RawWalletTrade, Report, Swap, TokenMeta } from "./types";

const USDT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
const CASH_LIKE_ADDRESSES = [USDC, USDT];
// Dollar stablecoins, by CoinGecko coin id. Treated as dollars: no lots, no gains.
const CASH_LIKE_IDS = new Set(["usd-coin", "tether", "usd1-wlfi", "global-dollar", "paypal-usd", "dai", "usds"]);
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
  // Load trades from July 1 of the year before, so tokens bought late last year get a cost basis.
  // CoinGecko's wallet trades went back at least to July 2025 when tested on Dec 10, 2026.
  // Override with HISTORY_START (YYYY-MM-DD).
  const start = process.env.HISTORY_START?.trim();
  const historyFrom = new Date(start ? `${start}T00:00:00Z` : `${year - 1}-07-01T00:00:00Z`);
  if (Number.isNaN(historyFrom.getTime())) throw new Error("HISTORY_START must be YYYY-MM-DD");
  // CoinGecko rejects a `to` in the future, so stay a minute behind our own clock
  const historyTo = live ? new Date(Date.now() - 60_000) : sampleHistoryEnd;

  const raw = live ? await fetchWalletTrades(wallet, historyFrom, historyTo) : sampleTrades(historyFrom, historyTo);
  const anomalous = raw.filter((t) => t.attributes.is_anomalous).length;
  const swaps = raw.filter((t) => !t.attributes.is_anomalous).map(toSwap);

  const addresses = [...new Set(swaps.flatMap((s) => [s.fromToken, s.toToken]))];
  const tokens: Record<string, TokenMeta> = live ? await fetchTokenMeta(addresses) : sampleMeta();
  const CASH_LIKE = new Set([
    ...CASH_LIKE_ADDRESSES,
    ...Object.values(tokens)
      .filter((t) => t.coingeckoCoinId && CASH_LIKE_IDS.has(t.coingeckoCoinId))
      .map((t) => t.address),
  ]);

  const { disposals: allDisposals, open } = runFifo(swaps, CASH_LIKE);
  const yearStart = `${year}-01-01`;
  const yearEnd = `${year + 1}-01-01`;
  const disposals = allDisposals.filter((d) => d.time >= yearStart && d.time < yearEnd).reverse();

  // What the wallet really holds now. Swap history alone over-counts: tokens sent out by transfer still look held.
  let holdings: Holding[];
  if (live) {
    holdings = await fetchHoldings(wallet, DUST_USD);
  } else {
    const openTokens = [...open.keys()];
    const prices = samplePrices(openTokens);
    holdings = openTokens.map((address) => {
      const amount = open.get(address)!.reduce((s, l) => s + l.amount, 0);
      const p = prices[address];
      const decimals = 6; // sample tokens are made up; sells are disabled on sample data
      return { address, amount, amountRaw: Math.floor(amount * 10 ** decimals).toString(), decimals, priceUsd: p.priceUsd, valueUsd: p.priceUsd == null ? null : amount * p.priceUsd, reserveUsd: p.reserveUsd };
    });
  }

  const positions: OpenPosition[] = [];
  for (const h of holdings) {
    if (CASH_LIKE.has(h.address) || h.amount <= 0) continue;
    if (h.valueUsd != null && h.valueUsd < DUST_USD) continue;
    // cost the held amount from the open lots, oldest first; anything beyond the lots has no known cost
    let need = h.amount;
    let costUsd = 0;
    for (const lot of open.get(h.address) ?? []) {
      if (need <= 0) break;
      const take = Math.min(lot.amount, need);
      costUsd += take * lot.costPerUnit;
      need -= take;
    }
    const unknownCostAmount = need > h.amount * 1e-9 ? need : 0;
    const costedAmount = h.amount - unknownCostAmount;
    const costedValue = h.priceUsd == null ? null : costedAmount * h.priceUsd;
    positions.push({
      token: h.address,
      amount: h.amount,
      amountRaw: h.amountRaw,
      decimals: h.decimals,
      costUsd,
      priceUsd: h.priceUsd,
      valueUsd: h.valueUsd,
      // unrealized only over the part with a known cost
      unrealizedUsd: costedValue == null || costedAmount === 0 ? null : costedValue - costUsd,
      unknownCostAmount,
      reserveUsd: h.reserveUsd,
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
  const unpricedTrades = swaps.filter((s) => s.valueUsd === null || !Number.isFinite(s.valueUsd)).length;
  if (unpricedTrades)
    warnings.push(`${unpricedTrades} trade(s) came back without a USD value and were left out, so related sales may show no known cost.`);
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
