"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useWallet } from "@solana/wallet-adapter-react";
import { disposalsCsv } from "@/lib/csv";
import type { OpenPosition, Report } from "@/lib/types";
import { SellDialog } from "./sell-dialog";

// the wallet button reads browser-only wallet state, so render it on the client only
const WalletMultiButton = dynamic(() => import("@solana/wallet-adapter-react-ui").then((m) => m.WalletMultiButton), {
  ssr: false,
});

const SAMPLE_WALLET = "Harvest1111111111111111111111111111111111111";
const YEAR = 2026;

const fmtUsd = (n: number | null, signed = false) => {
  if (n === null) return "—";
  const s = Math.abs(n).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
  if (!signed) return n < 0 ? `-${s}` : s;
  return n > 0 ? `+${s}` : n < 0 ? `-${s}` : s;
};
const fmtAmt = (n: number) =>
  n >= 1000 ? n.toLocaleString("en-US", { maximumFractionDigits: 0 }) : n.toLocaleString("en-US", { maximumSignificantDigits: 5 });
const tone = (n: number | null) => (n === null ? "text-zinc-400" : n < 0 ? "text-loss" : n > 0 ? "text-harvest" : "");

export default function Home() {
  const [wallet, setWallet] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [selling, setSelling] = useState<OpenPosition | null>(null);
  const { publicKey, wallet: walletAdapter } = useWallet();
  const connected = publicKey?.toBase58() ?? null;

  const check = useCallback(async (address: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/report?wallet=${encodeURIComponent(address)}&year=${YEAR}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`);
      setReport(body as Report);
    } catch (e) {
      setReport(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  // connecting a wallet checks it straight away
  useEffect(() => {
    const adapter = walletAdapter?.adapter;
    if (!adapter) return;
    const onConnect = (pk: { toBase58(): string }) => {
      const address = pk.toBase58();
      setWallet(address);
      check(address);
    };
    adapter.on("connect", onConnect);
    return () => {
      adapter.off("connect", onConnect);
    };
  }, [walletAdapter, check]);

  const canSell = !!report && report.source === "coingecko" && connected === report.wallet;

  function downloadCsv() {
    if (!report) return;
    const blob = new Blob([disposalsCsv(report)], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `harvest-${report.year}-${report.wallet.slice(0, 6)}${report.source === "sample" ? "-sample" : ""}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const sym = (addr: string) => report?.tokens[addr]?.symbol ?? `${addr.slice(0, 4)}…${addr.slice(-4)}`;
  const longTail = (addr: string) => report?.tokens[addr] && report.tokens[addr].coingeckoCoinId === null;

  return (
    <main className="mx-auto w-full max-w-5xl px-5 py-10">
      <header className="mb-8">
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm font-medium uppercase tracking-wider text-harvest">Harvest</p>
          <WalletMultiButton style={{ height: 40, fontSize: 14, borderRadius: 8, background: "#2f6b3a" }} />
        </div>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">Your {YEAR} Solana gains, before Dec 31</h1>
        <p className="mt-2 max-w-2xl text-zinc-600">
          Connect or paste a wallet to see realized gains and losses from every swap, priced by CoinGecko, including the memecoins tax
          apps can&apos;t price. Then see which losing bags you could still sell this year.
        </p>
      </header>

      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          check(wallet.trim());
        }}
      >
        <input
          className="flex-1 rounded-lg border border-zinc-300 bg-white px-4 py-3 font-mono text-sm outline-none focus:border-harvest"
          placeholder="Solana wallet address"
          value={wallet}
          onChange={(e) => setWallet(e.target.value)}
          spellCheck={false}
          aria-label="Solana wallet address"
        />
        <button
          type="submit"
          disabled={loading || !wallet.trim()}
          className="rounded-lg bg-harvest px-5 py-3 font-medium text-white disabled:opacity-50"
        >
          {loading ? "Checking…" : "Check gains"}
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={() => {
            setWallet(SAMPLE_WALLET);
            check(SAMPLE_WALLET);
          }}
          className="rounded-lg border border-zinc-300 bg-white px-5 py-3 font-medium disabled:opacity-50"
        >
          Try a sample wallet
        </button>
      </form>

      {error && <p className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-loss">{error}</p>}

      {report && (
        <div className="mt-8 space-y-8">
          {report.source === "sample" && (
            <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <strong>Sample data.</strong> No CoinGecko key is configured yet, so these trades, tokens and prices are made up
              to show how Harvest works. They are not this wallet&apos;s real activity.
            </p>
          )}

          <section className="grid gap-3 sm:grid-cols-3">
            <Stat
              label={`Net realized in ${report.year}`}
              value={fmtUsd(report.summary.netRealizedUsd, true)}
              className={tone(report.summary.netRealizedUsd)}
              note={`${fmtUsd(report.summary.realizedGainUsd)} gains, ${fmtUsd(report.summary.realizedLossUsd)} losses across ${report.summary.trades} trades in ${report.summary.tokensTraded} tokens`}
            />
            <Stat
              label="Unrealized loss in losing bags"
              value={fmtUsd(report.summary.harvestableLossUsd, true)}
              className={tone(report.summary.harvestableLossUsd)}
              note={`${report.summary.losingBags} bag${report.summary.losingBags === 1 ? "" : "s"} below what you paid`}
            />
            <Stat
              label="Net if you sell them before Dec 31"
              value={fmtUsd(report.summary.netAfterHarvestUsd, true)}
              className={tone(report.summary.netAfterHarvestUsd)}
              note={`${report.summary.longTailTokens} of your tokens aren't listed on CoinGecko's main site; priced from onchain pools`}
            />
          </section>

          {report.warnings.length > 0 && (
            <ul className="space-y-1 text-sm text-zinc-600">
              {report.warnings.map((w) => (
                <li key={w}>• {w}</li>
              ))}
            </ul>
          )}

          <section>
            <h2 className="mb-1 text-xl font-semibold">Losing bags you still hold</h2>
            <p className="mb-3 text-sm text-zinc-500">
              {canSell
                ? "Sell a bag before Dec 31 to realize the loss. Each sale is a Jupiter swap you approve in your wallet."
                : report.source === "coingecko"
                  ? "Connect this wallet to sell a bag from here."
                  : "Selling is turned off on sample data."}
            </p>
            <Table
              head={["Token", "Amount", "Paid", "Worth now", "Unrealized", "Pool liquidity", ...(canSell ? [""] : [])]}
              empty="No open positions below cost."
              rows={report.positions
                .filter((p) => (p.unrealizedUsd ?? 0) < 0)
                .map((p) => [
                  <TokenCell key="t" symbol={sym(p.token)} longTail={!!longTail(p.token)} />,
                  fmtAmt(p.amount),
                  fmtUsd(p.costUsd),
                  fmtUsd(p.valueUsd),
                  <span key="u" className={tone(p.unrealizedUsd)}>
                    {fmtUsd(p.unrealizedUsd, true)}
                  </span>,
                  fmtUsd(p.reserveUsd),
                  ...(canSell
                    ? [
                        <button
                          key="s"
                          onClick={() => setSelling(p)}
                          className="rounded-md border border-harvest px-3 py-1 text-xs font-medium text-harvest hover:bg-harvest hover:text-white"
                        >
                          Sell
                        </button>,
                      ]
                    : []),
                ])}
            />
          </section>

          <section>
            <div className="mb-3 flex items-end justify-between gap-4">
              <h2 className="text-xl font-semibold">Realized in {report.year}</h2>
              <button onClick={downloadCsv} className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium">
                Download CSV
              </button>
            </div>
            <Table
              head={["Date sold", "Token", "Amount", "Proceeds", "Cost", "Gain / loss", "Held"]}
              empty="No sales this year."
              rows={report.disposals.map((d) => [
                d.time.slice(0, 10),
                <TokenCell key="t" symbol={sym(d.token)} longTail={!!longTail(d.token)} />,
                fmtAmt(d.amount),
                fmtUsd(d.proceedsUsd),
                d.costUsd === null ? <span key="c" className="text-amber-700">unknown</span> : fmtUsd(d.costUsd),
                <span key="g" className={tone(d.gainUsd)}>
                  {fmtUsd(d.gainUsd, true)}
                  {d.unmatchedAmount > 0 && d.costUsd !== null ? " *" : ""}
                </span>,
                d.holdingDays === null ? "—" : `${d.holdingDays}d`,
              ])}
            />
          </section>
        </div>
      )}

      {selling && report && (
        <SellDialog
          position={selling}
          symbol={sym(selling.token)}
          wallet={report.wallet}
          onClose={() => setSelling(null)}
          // balances take a few seconds to reflect the swap
          onSold={() => setTimeout(() => check(report.wallet), 5000)}
        />
      )}

      <footer className="mt-12 border-t border-zinc-200 pt-4 text-xs text-zinc-500">
        <p>
          Data by{" "}
          <a className="underline" href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">
            CoinGecko API
          </a>
          . Cost basis is first-in, first-out. This is information to help you plan, not tax advice; rules differ by country.
        </p>
      </footer>
    </main>
  );
}

function Stat({ label, value, note, className = "" }: { label: string; value: string; note: string; className?: string }) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4">
      <p className="text-sm text-zinc-500">{label}</p>
      <p className={`tabular mt-1 text-2xl font-semibold ${className}`}>{value}</p>
      <p className="mt-1 text-xs text-zinc-500">{note}</p>
    </div>
  );
}

function TokenCell({ symbol, longTail }: { symbol: string; longTail: boolean }) {
  return (
    <span className="whitespace-nowrap font-medium">
      {symbol}
      {longTail && (
        <span
          className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-amber-800"
          title="Not listed on CoinGecko's main site; priced from its onchain DEX data"
        >
          long tail
        </span>
      )}
    </span>
  );
}

function Table({ head, rows, empty }: { head: string[]; rows: React.ReactNode[][]; empty: string }) {
  if (rows.length === 0) return <p className="text-sm text-zinc-500">{empty}</p>;
  return (
    <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
      <table className="tabular w-full text-sm">
        <thead className="bg-zinc-50 text-left text-zinc-500">
          <tr>
            {head.map((h, i) => (
              <th key={h} className={`px-3 py-2 font-medium ${i > 1 ? "text-right" : ""}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-zinc-100">
              {r.map((c, j) => (
                <td key={j} className={`px-3 py-2 ${j > 1 ? "text-right" : ""}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
