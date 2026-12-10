import type { Disposal, Swap } from "./types";

interface Lot {
  amount: number;
  costPerUnit: number;
  acquired: string;
}

export interface LotEngineResult {
  disposals: Disposal[];
  /** remaining lots per token after every swap */
  open: Map<string, Lot[]>;
}

const EPS = 1e-12;
const DAY_MS = 86_400_000;

/**
 * First-in, first-out cost basis over a list of swaps.
 * Each swap disposes of `fromToken` and acquires `toToken`, both valued at the swap's USD value.
 * Tokens in `cashLike` (USDC, USDT) are treated as dollars: no lots, no disposals.
 */
export function runFifo(swaps: Swap[], cashLike: Set<string>): LotEngineResult {
  const sorted = [...swaps].sort((a, b) => a.time.localeCompare(b.time));
  const open = new Map<string, Lot[]>();
  const disposals: Disposal[] = [];

  for (const s of sorted) {
    if (s.valueUsd === null || !Number.isFinite(s.valueUsd)) continue;

    if (!cashLike.has(s.fromToken) && s.fromAmount > 0) {
      disposals.push(dispose(open, s.fromToken, s.fromAmount, s.valueUsd, s));
    }
    if (!cashLike.has(s.toToken) && s.toAmount > 0) {
      const lots = open.get(s.toToken) ?? [];
      lots.push({ amount: s.toAmount, costPerUnit: s.valueUsd / s.toAmount, acquired: s.time });
      open.set(s.toToken, lots);
    }
  }

  for (const [token, lots] of open) {
    if (lots.length === 0) open.delete(token);
  }
  return { disposals, open };
}

function dispose(open: Map<string, Lot[]>, token: string, amount: number, proceedsUsd: number, s: Swap): Disposal {
  const lots = open.get(token) ?? [];
  let remaining = amount;
  let cost = 0;
  let acquiredFirst: string | null = null;

  while (remaining > EPS && lots.length > 0) {
    const lot = lots[0];
    const take = Math.min(lot.amount, remaining);
    cost += take * lot.costPerUnit;
    acquiredFirst ??= lot.acquired;
    lot.amount -= take;
    remaining -= take;
    if (lot.amount <= EPS * Math.max(1, amount)) lots.shift();
  }
  open.set(token, lots);

  // relative tolerance: selling a whole bag rarely matches the summed lots to the last bit
  const unmatchedAmount = remaining > amount * 1e-9 ? remaining : 0;
  const matchedShare = (amount - unmatchedAmount) / amount;
  const matchedProceeds = proceedsUsd * matchedShare;
  const hasCost = matchedShare > 0;

  return {
    txHash: s.txHash,
    time: s.time,
    token,
    amount,
    proceedsUsd,
    // gain only covers the part of the sale with a known purchase; the rest is flagged
    costUsd: hasCost ? cost : null,
    gainUsd: hasCost ? matchedProceeds - cost : null,
    acquiredFirst,
    holdingDays: acquiredFirst ? Math.floor((Date.parse(s.time) - Date.parse(acquiredFirst)) / DAY_MS) : null,
    unmatchedAmount,
  };
}
