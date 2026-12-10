import type { Report } from "./types";

const esc = (v: string | number | null) => {
  if (v === null) return "";
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const usd = (n: number | null) => (n === null ? null : n.toFixed(2));

/** One row per sale in the year, in the column order of a Form 8949-style list. */
export function disposalsCsv(r: Report): string {
  const header = [
    "Description",
    "Token address",
    "Date acquired",
    "Date sold",
    "Proceeds (USD)",
    "Cost basis (USD)",
    "Gain or loss (USD)",
    "Holding days",
    "Amount without known cost",
    "Transaction",
  ];
  const rows = [...r.disposals]
    .sort((a, b) => a.time.localeCompare(b.time))
    .map((d) => {
      const sym = r.tokens[d.token]?.symbol ?? d.token.slice(0, 6);
      return [
        `${d.amount.toPrecision(8)} ${sym}`,
        d.token,
        d.acquiredFirst?.slice(0, 10) ?? "",
        d.time.slice(0, 10),
        usd(d.proceedsUsd),
        usd(d.costUsd),
        usd(d.gainUsd),
        d.holdingDays,
        d.unmatchedAmount ? d.unmatchedAmount.toPrecision(8) : "",
        d.txHash,
      ];
    });
  // No comment line on top: tax apps expect the header in row 1.
  return [header.map(esc).join(","), ...rows.map((row) => row.map(esc).join(","))].join("\n") + "\n";
}
