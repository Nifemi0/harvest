import { describe, expect, it } from "vitest";
import { runFifo } from "./fifo";
import { dateWindows } from "./coingecko";
import type { Swap } from "./types";

const USDC = "USDC";
const cash = new Set([USDC]);
const swap = (time: string, fromToken: string, fromAmount: number, toToken: string, toAmount: number, valueUsd: number): Swap => ({
  txHash: time,
  time,
  dex: "test",
  fromToken,
  fromAmount,
  toToken,
  toAmount,
  valueUsd,
});

describe("runFifo", () => {
  it("matches sales to the oldest lots first", () => {
    const { disposals, open } = runFifo(
      [
        swap("2026-01-01", USDC, 100, "MEME", 100, 100), // $1.00 each
        swap("2026-02-01", USDC, 200, "MEME", 100, 200), // $2.00 each
        swap("2026-03-01", "MEME", 150, USDC, 450, 450), // sell 150 at $3.00
      ],
      cash,
    );
    expect(disposals).toHaveLength(1);
    expect(disposals[0].costUsd).toBeCloseTo(100 + 50 * 2);
    expect(disposals[0].gainUsd).toBeCloseTo(450 - 200);
    expect(disposals[0].acquiredFirst).toBe("2026-01-01");
    expect(disposals[0].holdingDays).toBe(59);
    const left = open.get("MEME")!;
    expect(left).toHaveLength(1);
    expect(left[0].amount).toBeCloseTo(50);
    expect(left[0].costPerUnit).toBeCloseTo(2);
  });

  it("treats a token-to-token swap as a sale of one and a buy of the other", () => {
    const { disposals, open } = runFifo(
      [swap("2026-01-01", USDC, 100, "SOL", 1, 100), swap("2026-01-05", "SOL", 1, "MEME", 1000, 150)],
      cash,
    );
    expect(disposals).toHaveLength(1);
    expect(disposals[0].token).toBe("SOL");
    expect(disposals[0].gainUsd).toBeCloseTo(50);
    expect(open.get("MEME")![0].costPerUnit).toBeCloseTo(0.15);
    expect(open.has("SOL")).toBe(false);
  });

  it("flags the part of a sale with no known purchase and leaves it out of the gain", () => {
    const { disposals } = runFifo(
      [swap("2026-01-01", USDC, 10, "DRIP", 10, 10), swap("2026-02-01", "DRIP", 40, USDC, 80, 80)],
      cash,
    );
    expect(disposals[0].unmatchedAmount).toBeCloseTo(30);
    expect(disposals[0].costUsd).toBeCloseTo(10);
    // only the matched quarter of the proceeds counts: 20 - 10
    expect(disposals[0].gainUsd).toBeCloseTo(10);
  });

  it("doesn't flag float rounding when a whole bag is sold", () => {
    const { disposals, open } = runFifo(
      [
        swap("2026-01-01", USDC, 1, "M", 0.1 * 1e7, 1),
        swap("2026-01-02", USDC, 1, "M", 0.2 * 1e7, 1),
        swap("2026-01-03", "M", 0.1 * 1e7 + 0.2 * 1e7 + 1e-6, USDC, 3, 3),
      ],
      cash,
    );
    expect(disposals[0].unmatchedAmount).toBe(0);
    expect(open.has("M")).toBe(false);
  });

  it("gives a fully unmatched sale a null gain", () => {
    const { disposals } = runFifo([swap("2026-02-01", "DRIP", 40, USDC, 80, 80)], cash);
    expect(disposals[0].costUsd).toBeNull();
    expect(disposals[0].gainUsd).toBeNull();
  });

  it("skips swaps with no USD value", () => {
    const s = swap("2026-01-01", USDC, 1, "X", 1, 1);
    const { disposals, open } = runFifo([{ ...s, valueUsd: null }], cash);
    expect(disposals).toHaveLength(0);
    expect(open.size).toBe(0);
  });
});

describe("dateWindows", () => {
  it("splits a year into windows of at most 30 days with no gaps", () => {
    const from = new Date("2026-01-01T00:00:00Z");
    const to = new Date("2027-01-01T00:00:00Z");
    const w = dateWindows(from, to);
    expect(w).toHaveLength(13);
    expect(w[0][0].getTime()).toBe(from.getTime());
    expect(w.at(-1)![1].getTime()).toBe(to.getTime());
    for (let i = 1; i < w.length; i++) expect(w[i][0].getTime()).toBe(w[i - 1][1].getTime());
    for (const [a, b] of w) expect(b.getTime() - a.getTime()).toBeLessThanOrEqual(30 * 86_400_000);
  });
});
