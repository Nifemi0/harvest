"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { useWallet } from "@solana/wallet-adapter-react";
import { disposalsCsv } from "@/lib/csv";
import type { OpenPosition, Report } from "@/lib/types";
import { SellDialog } from "./sell-dialog";
import { FernStage, MAX_WITHERED, type StagePoint } from "./fern-stage";

// the wallet button reads browser-only wallet state, so render it on the client only
const WalletMultiButton = dynamic(() => import("@solana/wallet-adapter-react-ui").then((m) => m.WalletMultiButton), {
  ssr: false,
});

const SAMPLE_WALLET = "Harvest1111111111111111111111111111111111111";
const YEAR = 2026;
const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"];
const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];

const fmtUsd = (n: number | null, signed = false) => {
  if (n === null) return "—";
  const s = Math.abs(n).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
  if (!signed) return n < 0 ? `−${s}` : s;
  return n > 0 ? `+${s}` : n < 0 ? `−${s}` : s;
};
const fmtAmt = (n: number) =>
  n >= 1000 ? n.toLocaleString("en-US", { maximumFractionDigits: 0 }) : n.toLocaleString("en-US", { maximumSignificantDigits: 5 });
const tone = (n: number | null) => (n === null ? "opacity-40" : n < 0 ? "text-loss" : "");
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

const subscribeWide = (cb: () => void) => {
  const m = window.matchMedia("(min-width: 900px)");
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
function useWide() {
  return useSyncExternalStore(subscribeWide, () => window.matchMedia("(min-width: 900px)").matches, () => true);
}

export default function Home() {
  const [wallet, setWallet] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [selling, setSelling] = useState<OpenPosition | null>(null);
  const [sold, setSold] = useState<string[]>([]);
  const [focus, setFocus] = useState<number | null>(null);
  const [introDone, setIntroDone] = useState(false);
  const { publicKey, wallet: walletAdapter } = useWallet();
  const connected = publicKey?.toBase58() ?? null;
  const wide = useWide();

  useEffect(() => {
    const t = setTimeout(() => setIntroDone(true), 3600);
    return () => clearTimeout(t);
  }, []);

  const check = useCallback(async (address: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/report?wallet=${encodeURIComponent(address)}&year=${YEAR}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`);
      setReport((prev) => {
        if (prev?.wallet !== (body as Report).wallet) setSold([]);
        return body as Report;
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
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
  const bags = useMemo(
    () => (report ? report.positions.filter((p) => (p.unrealizedUsd ?? 0) < 0).sort((a, b) => (a.unrealizedUsd ?? 0) - (b.unrealizedUsd ?? 0)) : []),
    [report],
  );
  const pinned = bags.slice(0, MAX_WITHERED);
  const withered = report ? pinned.length : 5;
  // the biggest loss hangs on the highest withered leaf; loss indices run base to tip
  const lossIndex = (rank: number) => withered - 1 - rank;
  const fallen = pinned.flatMap((b, r) => (sold.includes(b.token) ? [lossIndex(r)] : []));

  function downloadCsv() {
    if (!report) return;
    const blob = new Blob([disposalsCsv(report)], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `harvest-${report.year}-${report.wallet.slice(0, 6)}${report.source === "sample" ? "-sample" : ""}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const sym = (addr: string) => report?.tokens[addr]?.symbol ?? short(addr);
  const longTail = (addr: string) => !!report?.tokens[addr] && report.tokens[addr].coingeckoCoinId === null;

  // positions of the withered leaves arrive every frame; labels and leader lines follow them without re-rendering
  const stageRef = useRef<HTMLDivElement>(null);
  const onFrame = useCallback((pts: StagePoint[]) => {
    const stage = stageRef.current;
    if (!stage) return;
    const box = stage.getBoundingClientRect();
    stage.querySelectorAll<SVGLineElement>("line[data-leaf]").forEach((ln) => {
      const p = pts[Number(ln.dataset.leaf)];
      const label = ln.dataset.label ? stage.querySelector<HTMLElement>(`[data-label="${ln.dataset.label}"]:not(line)`) : null;
      if (!p || !label) {
        ln.style.opacity = "0";
        return;
      }
      ln.style.opacity = "1";
      // from beside the label's first line, on the side facing its leaf, in the stage's own coordinates
      const r = label.getBoundingClientRect();
      const toRight = p.x > r.right - box.left;
      ln.setAttribute("x1", String(toRight ? r.right - box.left + 8 : r.left - box.left - 10));
      ln.setAttribute("y1", String(r.top - box.top + 16));
      ln.setAttribute("x2", String(p.x));
      ln.setAttribute("y2", String(p.y));
    });
    stage.querySelectorAll<SVGCircleElement>("circle[data-leaf]").forEach((c) => {
      const p = pts[Number(c.dataset.leaf)];
      c.style.opacity = p ? "1" : "0";
      if (p) {
        c.setAttribute("cx", String(p.x));
        c.setAttribute("cy", String(p.y));
      }
    });
    stage.querySelectorAll<HTMLElement>("[data-pin]").forEach((el) => {
      const p = pts[Number(el.dataset.pin)];
      el.style.opacity = p ? "1" : "0";
      if (p) el.style.transform = `translate(${p.x + 8}px, ${p.y - 22}px)`;
    });
  }, []);

  const results = !!report;
  const layout = !wide ? { center: 0.5, width: 0.86 } : results ? { center: 0.3, width: 0.5 } : { center: 0.5, width: 0.82 };

  return (
    <>
      <span className="plate-mask" aria-hidden="true" />
      {["t", "r", "b", "l"].map((s) => (
        <span key={s} className={`plate-line ${s}`} aria-hidden="true" />
      ))}

      <main className="relative mx-auto min-h-svh w-full" style={{ padding: "var(--frame)" }}>
        <header className="relative z-10 flex items-baseline justify-between gap-4 px-5 pt-6 md:px-12 md:pt-9">
          <div className="flex items-baseline gap-5">
            <button
              onClick={() => setReport(null)}
              className="fade font-serif text-[30px] leading-none font-medium italic md:text-[34px]"
              style={{ ["--d" as string]: "0.3s" }}
            >
              Harvest
            </button>
            <p className="fade hidden text-[11px] opacity-70 sm:block" style={{ ["--d" as string]: "0.5s" }}>
              {report ? `Specimen ${short(report.wallet)}, collected ${report.year}` : `Plate XII, the year ${YEAR}`}
            </p>
          </div>
          <div className="harvest-wallet fade" style={{ ["--d" as string]: "0.6s" }}>
            <WalletMultiButton>{connected ? undefined : "Connect wallet"}</WalletMultiButton>
          </div>
        </header>

        <section className="relative grid min-h-[calc(100svh-2*var(--frame)-80px)] grid-cols-1 min-[900px]:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]">
          {/* the fern: right column on wide screens, on top on phones */}
          <div
            ref={stageRef}
            className="relative order-first h-[56svh] min-[900px]:sticky min-[900px]:top-[var(--frame)] min-[900px]:order-last min-[900px]:h-[calc(100svh-2*var(--frame)-80px)]"
          >
            <FernStage
              className="absolute inset-0"
              withered={withered}
              fallen={fallen}
              focus={focus}
              layout={layout}
              skipIntro={introDone}
              onFrame={onFrame}
            />
            <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
              {!results && (
                <>
                  {/* wide: the label sits right and points at a right-hand leaf; phones: left, at a left-hand leaf */}
                  <line data-leaf={wide ? 1 : 2} data-label="withered" stroke="#151513" strokeWidth={1} style={{ opacity: 0 }} />
                  <circle data-leaf={wide ? 1 : 2} r={3} fill="#151513" style={{ opacity: 0 }} />
                </>
              )}
              {results && wide &&
                pinned.map((b, r) => (
                  <g key={b.token}>
                    <line data-leaf={lossIndex(r)} data-label={`bag-${r}`} stroke="#151513" strokeWidth={1} style={{ opacity: 0 }} />
                    <circle data-leaf={lossIndex(r)} r={3} fill="#151513" style={{ opacity: 0 }} />
                  </g>
                ))}
            </svg>

            {!results && (
              <>
                <div
                  data-label="withered"
                  className={`fade absolute ${wide ? "right-8 bottom-[22%] text-right" : "top-[44%] left-1"}`}
                  style={{ ["--d" as string]: "3.3s" }}
                >
                  <p className="font-serif text-[22px] italic">withered</p>
                  <p className="text-[10.5px] text-loss">sell before 31 Dec</p>
                </div>
                <div
                  className="stamp absolute bottom-6 left-2 px-5 py-3 text-center min-[900px]:bottom-12 min-[900px]:left-0"
                  aria-label="Sell before 31 December 2026"
                >
                  <p className="text-[13px] font-bold tracking-[0.12em]">SELL BEFORE</p>
                  <p className="nums font-serif text-[26px] leading-tight font-semibold">31 · XII · {YEAR}</p>
                </div>
              </>
            )}

            {results && wide && (
              <ol className="absolute inset-y-0 right-6 flex w-[36%] flex-col justify-center gap-7 py-10 xl:right-12">
                {pinned.map((b, r) => (
                  <Specimen
                    key={b.token}
                    n={r}
                    bag={b}
                    symbol={sym(b.token)}
                    longTail={longTail(b.token)}
                    sold={sold.includes(b.token)}
                    canSell={canSell}
                    onSell={() => setSelling(b)}
                    onFocus={(on) => setFocus(on ? lossIndex(r) : null)}
                  />
                ))}
              </ol>
            )}
            {results && !wide &&
              pinned.map((b, r) => (
                <span
                  key={b.token}
                  data-pin={lossIndex(r)}
                  className="pointer-events-none absolute top-0 left-0 font-serif text-[17px] italic"
                  style={{ opacity: 0 }}
                >
                  {ROMAN[r]}.
                </span>
              ))}
          </div>

          <div className="relative z-10 px-5 pb-10 md:px-12">
            {!report ? (
              <Landing
                wallet={wallet}
                setWallet={setWallet}
                loading={loading}
                error={error}
                onCheck={(a) => check(a)}
                onSample={() => {
                  setWallet(SAMPLE_WALLET);
                  check(SAMPLE_WALLET);
                }}
              />
            ) : (
              <ResultsSheet
                report={report}
                bags={bags}
                pinned={pinned}
                sold={sold}
                canSell={canSell}
                wide={wide}
                sym={sym}
                longTail={longTail}
                onSell={setSelling}
                onCsv={downloadCsv}
                onAnother={() => {
                  setReport(null);
                  setWallet("");
                }}
              />
            )}
          </div>
        </section>

        {report && (
          <Record
            report={report}
            bags={bags}
            sold={sold}
            canSell={canSell}
            sym={sym}
            longTail={longTail}
            onSell={setSelling}
            onCsv={downloadCsv}
          />
        )}

        <footer className="px-5 pt-6 pb-10 text-[11px] opacity-70 md:px-12">
          <p className="max-w-2xl">
            Data by{" "}
            <a className="inklink" href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">
              CoinGecko API
            </a>
            . Cost basis is first-in, first-out. This is information to help you plan, not tax advice; rules differ by country.
          </p>
        </footer>
      </main>

      {selling && report && (
        <SellDialog
          position={selling}
          symbol={sym(selling.token)}
          wallet={report.wallet}
          onClose={() => setSelling(null)}
          onSold={() => {
            const token = selling.token;
            setSold((s) => (s.includes(token) ? s : [...s, token]));
            // balances take a few seconds to reflect the swap
            setTimeout(() => check(report.wallet), 5000);
          }}
        />
      )}
    </>
  );
}

const daysLeft = () => Math.max(0, Math.ceil((new Date(YEAR, 11, 31, 23, 59, 59).getTime() - Date.now()) / 86_400_000));
const noSubscribe = () => () => {};

function DaysLeft() {
  // the reader's own clock decides the count
  const days = useSyncExternalStore(noSubscribe, daysLeft, () => null);
  return days === null ? <>the last days</> : <>{days} days</>;
}

function Landing({
  wallet,
  setWallet,
  loading,
  error,
  onCheck,
  onSample,
}: {
  wallet: string;
  setWallet: (s: string) => void;
  loading: boolean;
  error: string | null;
  onCheck: (a: string) => void;
  onSample: () => void;
}) {
  const d = (s: number) => ({ ["--d" as string]: `${s}s` });
  return (
    <div className="flex h-full flex-col pt-6 min-[900px]:pt-[9svh]">
      <h1 className="font-serif text-[clamp(52px,7.4vw,112px)] leading-[0.94] font-normal tracking-[-0.01em]">
        <span className="rise block" style={d(0.7)}>
          Prune the
        </span>
        <span className="rise block" style={d(0.86)}>
          <em className="font-medium text-loss">dead</em> leaves
        </span>
        <span className="rise block" style={d(1.02)}>
          before the
        </span>
        <span className="rise block" style={d(1.18)}>
          <em>year turns.</em>
        </span>
      </h1>
      <p className="rise mt-8 max-w-[460px] text-[13px] leading-[1.7] opacity-75" style={d(1.6)}>
        Every swap you made in {YEAR}, priced by CoinGecko down to the smallest memecoin. Harvest finds the losing bags worth
        selling before December 31.
      </p>
      <form
        className="rise mt-9 flex max-w-[620px] flex-col gap-3 sm:flex-row sm:items-end sm:gap-5"
        style={d(1.9)}
        onSubmit={(e) => {
          e.preventDefault();
          if (wallet.trim()) onCheck(wallet.trim());
        }}
      >
        <input
          className="min-w-0 flex-1 border-b border-ink bg-transparent pt-2 pb-2.5 text-[13px] outline-none placeholder:text-ink/45 focus:border-loss"
          placeholder="Paste a Solana wallet address"
          value={wallet}
          onChange={(e) => setWallet(e.target.value)}
          spellCheck={false}
          aria-label="Solana wallet address"
        />
        <button
          type="submit"
          disabled={loading || !wallet.trim()}
          className="bg-ink px-6 py-3.5 text-[13px] font-semibold text-paper transition-colors hover:bg-loss disabled:opacity-60 disabled:hover:bg-ink"
        >
          {loading ? "Reading the year…" : "Check my year"}
        </button>
      </form>
      <button type="button" onClick={onSample} disabled={loading} className="rise inklink mt-6 self-start text-[12px]" style={d(2.05)}>
        or try a sample wallet
      </button>
      {error && <p className="mt-5 max-w-[620px] border-l-2 border-loss pl-3 text-[12px] text-loss">{error}</p>}
      <p className="fade mt-auto pt-14 font-serif text-[19px] italic opacity-85" style={d(2.6)}>
        Fig. 1. <span className="ml-2">Portfolium annuum, as it stands with <DaysLeft /> left in the year.</span>
      </p>
    </div>
  );
}

function Specimen({
  n,
  bag,
  symbol,
  longTail,
  sold,
  canSell,
  onSell,
  onFocus,
}: {
  n: number;
  bag: OpenPosition;
  symbol: string;
  longTail: boolean;
  sold: boolean;
  canSell: boolean;
  onSell: () => void;
  onFocus: (on: boolean) => void;
}) {
  return (
    <li
      data-label={`bag-${n}`}
      className="rise relative"
      style={{ ["--d" as string]: `${0.25 + n * 0.09}s` }}
      onPointerEnter={() => onFocus(true)}
      onPointerLeave={() => onFocus(false)}
    >
      <p className={`font-serif text-[24px] leading-none ${sold ? "line-through decoration-1 opacity-40" : ""}`}>
        <span className="mr-2">{ROMAN[n]}.</span>
        {symbol}
        {longTail && <LongTail />}
      </p>
      <p className={`tabular mt-2 text-[10.5px] text-loss ${sold ? "opacity-40" : ""}`}>
        {fmtUsd(bag.unrealizedUsd, true)} <span className="ml-1">on {fmtUsd(bag.costUsd)} paid</span>
      </p>
      {sold ? (
        <p className="mt-2 text-[10.5px] font-semibold">Sold, loss booked</p>
      ) : canSell ? (
        <button onClick={onSell} className="inklink mt-2 text-[11px] font-semibold">
          Sell
        </button>
      ) : null}
    </li>
  );
}

function LongTail() {
  return (
    <span
      className="ml-2 inline-block translate-y-[-3px] border border-current px-1 py-px align-middle font-mono text-[9px] tracking-wider uppercase not-italic opacity-70"
      title="Not listed on CoinGecko's main site; priced from its onchain DEX data"
    >
      long tail
    </span>
  );
}

function Money({ value, className }: { value: number; className?: string }) {
  // counts from the last figure shown to the new one
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const from = shown.current, to = value, t0 = performance.now();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const step = (now: number) => {
      const u = reduce ? 1 : Math.min(1, (now - t0) / 1400);
      const e = 1 - Math.pow(1 - u, 4);
      shown.current = from + (to - from) * e;
      el.textContent = fmtUsd(shown.current, true);
      if (u < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return (
    <span ref={ref} className={className}>
      {fmtUsd(value, true)}
    </span>
  );
}

function ResultsSheet({
  report,
  bags,
  pinned,
  sold,
  canSell,
  wide,
  sym,
  longTail,
  onSell,
  onCsv,
  onAnother,
}: {
  report: Report;
  bags: OpenPosition[];
  pinned: OpenPosition[];
  sold: string[];
  canSell: boolean;
  wide: boolean;
  sym: (a: string) => string;
  longTail: (a: string) => boolean;
  onSell: (p: OpenPosition) => void;
  onCsv: () => void;
  onAnother: () => void;
}) {
  const s = report.summary;
  const d = (x: number) => ({ ["--d" as string]: `${x}s` });
  const left = bags.filter((b) => !sold.includes(b.token));
  const word = WORDS[left.length] ?? String(left.length);
  return (
    <div className="pt-6 min-[900px]:pt-[7svh]">
      {report.source === "sample" && (
        <p className="fade mb-8 max-w-[560px] border-l-2 border-loss pl-3 text-[11.5px] leading-relaxed" style={d(0)}>
          <strong>Sample data.</strong> No CoinGecko key is configured yet, so these trades, tokens and prices are made up to show
          how Harvest works. They are not this wallet&apos;s real activity.
        </p>
      )}
      <p className="rise font-serif text-[21px] italic opacity-75" style={d(0.05)}>
        Net, every sale this year
      </p>
      <p className="rise tabular mt-1 font-serif text-[clamp(56px,7vw,108px)] leading-[1] font-normal" style={d(0.12)}>
        <Money value={s.netRealizedUsd} />
      </p>
      <dl className="mt-8 grid max-w-[600px] grid-cols-3 gap-4">
        {[
          ["gains", fmtUsd(s.realizedGainUsd, true), ""],
          ["losses", fmtUsd(s.realizedLossUsd, true), ""],
          ["after pruning", fmtUsd(s.netAfterHarvestUsd, true), "text-loss"],
        ].map(([label, value, cls], i) => (
          <div key={label} className="rise" style={d(0.25 + i * 0.08)}>
            <dt className="font-serif text-[18px] italic opacity-70">{label}</dt>
            <dd className={`tabular mt-2 text-[14px] font-medium sm:text-[16px] ${cls}`}>{value}</dd>
          </div>
        ))}
      </dl>
      <p className="rise mt-2 max-w-[600px] text-[10.5px] opacity-60" style={d(0.45)}>
        {s.trades} trades in {s.tokensTraded} tokens. &ldquo;After pruning&rdquo; is your net if you sell every losing bag before Dec 31.
      </p>

      <hr className="rise mt-9 max-w-[600px] border-ink" style={d(0.5)} />
      <h2 className="rise mt-7 font-serif text-[36px] leading-none md:text-[40px]" style={d(0.55)}>
        {word} withered {left.length === 1 ? "leaf" : "leaves"}
      </h2>
      <p className="rise mt-3 max-w-[560px] text-[12px] leading-relaxed opacity-80" style={d(0.6)}>
        {left.length === 0
          ? "Every bag you still hold is worth more than you paid. Nothing to prune this year."
          : `Sell ${left.length === 1 ? "it" : "them"} before 31 Dec to book ${fmtUsd(
              left.reduce((a, b) => a + (b.unrealizedUsd ?? 0), 0),
              true,
            )} of losses this year.`}{" "}
        {canSell
          ? "Each sale is a Jupiter swap you approve in your wallet."
          : report.source === "coingecko"
            ? "Connect this wallet to sell from here."
            : "Selling is turned off on sample data."}
      </p>

      {!wide && pinned.length > 0 && (
        <ol className="mt-7 space-y-5">
          {pinned.map((b, r) => (
            <Specimen
              key={b.token}
              n={r}
              bag={b}
              symbol={sym(b.token)}
              longTail={longTail(b.token)}
              sold={sold.includes(b.token)}
              canSell={canSell}
              onSell={() => onSell(b)}
              onFocus={() => {}}
            />
          ))}
        </ol>
      )}

      <div className="rise mt-7 max-w-[540px] space-y-2 text-[11px] leading-relaxed opacity-70" style={d(0.7)}>
        {s.longTailTokens > 0 && (
          <p>
            {s.longTailTokens} of the {s.tokensTraded} tokens you traded are long-tail coins CoinGecko prices from onchain pools.
          </p>
        )}
        {report.warnings.map((w) => (
          <p key={w}>{w}</p>
        ))}
      </div>

      <div className="rise mt-9 flex flex-wrap gap-x-8 gap-y-3 text-[12px] font-semibold" style={d(0.8)}>
        <button onClick={onCsv} className="inklink">
          Download the full record as CSV
        </button>
        <button onClick={onAnother} className="inklink font-normal">
          Check another wallet
        </button>
      </div>
    </div>
  );
}

function Record({
  report,
  bags,
  sold,
  canSell,
  sym,
  longTail,
  onSell,
  onCsv,
}: {
  report: Report;
  bags: OpenPosition[];
  sold: string[];
  canSell: boolean;
  sym: (a: string) => string;
  longTail: (a: string) => boolean;
  onSell: (p: OpenPosition) => void;
  onCsv: () => void;
}) {
  const tokenCell = (addr: string) => (
    <span className="font-serif text-[17px] whitespace-nowrap">
      {sym(addr)}
      {longTail(addr) && <LongTail />}
    </span>
  );
  return (
    <section className="relative z-10 border-t border-ink px-5 pt-10 md:mx-12 md:px-0">
      <p className="text-[11px] opacity-60">Plate II</p>
      <h2 className="mt-1 font-serif text-[44px] leading-none md:text-[56px]">The record</h2>

      <h3 className="mt-10 font-serif text-[24px] italic">Every losing bag you still hold</h3>
      <Table
        head={["Token", "Amount", "Paid", "Worth now", "Unrealized", "Pool liquidity", ...(canSell ? [""] : [])]}
        empty="No open positions below cost."
        rows={bags.map((p) => [
          tokenCell(p.token),
          fmtAmt(p.amount),
          fmtUsd(p.costUsd),
          fmtUsd(p.valueUsd),
          <span key="u" className={tone(p.unrealizedUsd)}>
            {fmtUsd(p.unrealizedUsd, true)}
          </span>,
          fmtUsd(p.reserveUsd),
          ...(canSell
            ? [
                sold.includes(p.token) ? (
                  <span key="s" className="text-[11px] font-semibold">
                    Sold
                  </span>
                ) : (
                  <button key="s" onClick={() => onSell(p)} className="inklink text-[11px] font-semibold">
                    Sell
                  </button>
                ),
              ]
            : []),
        ])}
      />

      <div className="mt-12 flex flex-wrap items-baseline justify-between gap-4">
        <h3 className="font-serif text-[24px] italic">Realized in {report.year}</h3>
        <button onClick={onCsv} className="inklink text-[12px] font-semibold">
          Download CSV
        </button>
      </div>
      <Table
        head={["Date sold", "Token", "Amount", "Proceeds", "Cost", "Gain / loss", "Held"]}
        empty="No sales this year."
        rows={report.disposals.map((d) => [
          <span key="d" className="whitespace-nowrap">
            {d.time.slice(0, 10)}
          </span>,
          tokenCell(d.token),
          fmtAmt(d.amount),
          fmtUsd(d.proceedsUsd),
          d.costUsd === null ? (
            <span key="c" className="italic opacity-60">
              unknown
            </span>
          ) : (
            fmtUsd(d.costUsd)
          ),
          <span key="g" className={tone(d.gainUsd)}>
            {fmtUsd(d.gainUsd, true)}
            {d.unmatchedAmount > 0 && d.costUsd !== null ? " *" : ""}
          </span>,
          d.holdingDays === null ? "—" : `${d.holdingDays}d`,
        ])}
      />
    </section>
  );
}

function Table({ head, rows, empty }: { head: string[]; rows: React.ReactNode[][]; empty: string }) {
  if (rows.length === 0) return <p className="mt-4 text-[12px] opacity-60">{empty}</p>;
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="tabular w-full min-w-[640px] text-[12px]">
        <thead>
          <tr className="border-b border-ink text-left">
            {head.map((h, i) => (
              <th key={h || i} className={`py-2 pr-4 text-[10.5px] font-normal opacity-60 ${i > 1 ? "text-right" : ""}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-ink/15">
              {r.map((c, j) => (
                <td key={j} className={`py-2.5 pr-4 ${j > 1 ? "text-right" : ""}`}>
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
