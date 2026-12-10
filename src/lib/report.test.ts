import { beforeEach, describe, expect, it } from "vitest";
import { buildReport, isSolanaAddress } from "./report";
import { disposalsCsv } from "./csv";
import { SAMPLE_WALLET } from "./sample";

describe("buildReport on sample data", () => {
  beforeEach(() => {
    delete process.env.COINGECKO_PRO_API_KEY;
    delete process.env.HISTORY_START;
  });

  it("produces a consistent 2026 report", async () => {
    const r = await buildReport(SAMPLE_WALLET, 2026);
    expect(r.source).toBe("sample");
    expect(r.summary.trades).toBeGreaterThan(50);
    expect(r.disposals.length).toBeGreaterThan(10);
    expect(r.disposals.every((d) => d.time.startsWith("2026"))).toBe(true);

    const net = r.disposals.reduce((s, d) => s + (d.gainUsd ?? 0), 0);
    expect(r.summary.netRealizedUsd).toBeCloseTo(net, 6);
    expect(r.summary.netAfterHarvestUsd).toBeCloseTo(r.summary.netRealizedUsd + r.summary.harvestableLossUsd, 6);
    expect(r.summary.harvestableLossUsd).toBeLessThanOrEqual(0);

    // the DRIP sale has no purchase in the history, so it is flagged
    expect(r.summary.disposalsMissingCost).toBeGreaterThanOrEqual(1);
    expect(r.warnings.some((w) => w.includes("no purchase"))).toBe(true);
  });

  it("writes one CSV row per sale under a header", async () => {
    const r = await buildReport(SAMPLE_WALLET, 2026);
    const lines = disposalsCsv(r).trim().split("\n");
    expect(lines[0]).toMatch(/^Description,Token address,Date acquired,Date sold/);
    expect(lines).toHaveLength(r.disposals.length + 1);
  });
});

describe("isSolanaAddress", () => {
  it("accepts base58 addresses and rejects others", () => {
    expect(isSolanaAddress("So11111111111111111111111111111111111111112")).toBe(true);
    expect(isSolanaAddress("0x1234")).toBe(false);
    expect(isSolanaAddress("Il0O1111111111111111111111111111111111111")).toBe(false);
  });
});
