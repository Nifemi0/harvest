"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import dynamic from "next/dynamic";
import { useWallet } from "@solana/wallet-adapter-react";
import { disposalsCsv } from "@/lib/csv";
import type { OpenPosition, Report } from "@/lib/types";
import { SellDialog } from "./sell-dialog";
import { FernStage, MAX_WITHERED, type StagePoint } from "./fern-stage";
import { LandingSections } from "./landing-sections";

// the wallet button reads browser-only wallet state, so render it on the client only
const WalletMultiButton = dynamic(
  () =>
    import("@solana/wallet-adapter-react-ui").then((m) => m.WalletMultiButton),
  {
    ssr: false,
  },
);

const SAMPLE_WALLET = "Harvest1111111111111111111111111111111111111";
const YEAR = 2026;
const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"];

const fmtUsd = (n: number | null, signed = false) => {
  if (n === null) return "—";
  const s = Math.abs(n).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  });
  if (!signed) return n < 0 ? `−${s}` : s;
  return n > 0 ? `+${s}` : n < 0 ? `−${s}` : s;
};
const fmtAmt = (n: number) =>
  n >= 1000
    ? n.toLocaleString("en-US", { maximumFractionDigits: 0 })
    : n.toLocaleString("en-US", { maximumSignificantDigits: 5 });
const tone = (n: number | null) =>
  n === null ? "opacity-40" : n < 0 ? "text-loss" : "";
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

const subscribeWide = (cb: () => void) => {
  const m = window.matchMedia("(min-width: 900px)");
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
function useWide() {
  return useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia("(min-width: 900px)").matches,
    () => true,
  );
}

// the full landing page sections, behind ?sections=1 while the layout is being shown
const subscribeNone = () => () => {};
function useSectionsDraft() {
  return useSyncExternalStore(
    subscribeNone,
    () => new URLSearchParams(window.location.search).get("sections") === "1",
    () => false,
  );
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
  const sectionsDraft = useSectionsDraft();

  useEffect(() => {
    const t = setTimeout(() => setIntroDone(true), 3600);
    return () => clearTimeout(t);
  }, []);

  const check = useCallback(async (address: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/report?wallet=${encodeURIComponent(address)}&year=${YEAR}`,
      );
      const body = await res.json();
      if (!res.ok)
        throw new Error(body.error ?? `Request failed (${res.status})`);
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

  const canSell =
    !!report && report.source === "coingecko" && connected === report.wallet;
  const bags = useMemo(
    () =>
      report
        ? report.positions
            .filter((p) => (p.unrealizedUsd ?? 0) < 0)
            .sort((a, b) => (a.unrealizedUsd ?? 0) - (b.unrealizedUsd ?? 0))
        : [],
    [report],
  );
  const pinned = bags.slice(0, MAX_WITHERED);
  const withered = report ? pinned.length : 5;
  // the biggest loss hangs on the highest withered leaf; loss indices run base to tip
  const lossIndex = (rank: number) => withered - 1 - rank;
  const fallen = pinned.flatMap((b, r) =>
    sold.includes(b.token) ? [lossIndex(r)] : [],
  );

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
  const longTail = (addr: string) =>
    !!report?.tokens[addr] && report.tokens[addr].coingeckoCoinId === null;

  // positions of the withered leaves arrive every frame; labels and leader lines follow them without re-rendering
  const stageRef = useRef<HTMLDivElement>(null);
  const onFrame = useCallback((pts: StagePoint[]) => {
    const stage = stageRef.current;
    if (!stage) return;
    const box = stage.getBoundingClientRect();
    stage.querySelectorAll<SVGLineElement>("line[data-leaf]").forEach((ln) => {
      const p = pts[Number(ln.dataset.leaf)];
      const label = ln.dataset.label
        ? stage.querySelector<HTMLElement>(
            `[data-label="${ln.dataset.label}"]:not(line)`,
          )
        : null;
      if (!p || !label) {
        ln.style.opacity = "0";
        return;
      }
      ln.style.opacity = "1";
      // from beside the label's first line, on the side facing its leaf, in the stage's own coordinates
      const r = label.getBoundingClientRect();
      const toRight = p.x > r.right - box.left;
      ln.setAttribute(
        "x1",
        String(toRight ? r.right - box.left + 8 : r.left - box.left - 10),
      );
      ln.setAttribute("y1", String(r.top - box.top + 16));
      ln.setAttribute("x2", String(p.x));
      ln.setAttribute("y2", String(p.y));
    });
    stage
      .querySelectorAll<SVGCircleElement>("circle[data-leaf]")
      .forEach((c) => {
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
  // phones get an editorial landing: headline on top, the fern cropped at the right edge behind it
  const phoneHero = !wide && !report;
  const layout = phoneHero
    ? { center: 0.4, width: 1 }
    : !wide
      ? { center: 0.5, width: 0.86 }
      : results
        ? { center: 0.32, width: 0.52 }
        : { center: 0.5, width: 0.82 };
  const INK = "#efeadb";

  return (
    <>
      <main className="relative mx-auto min-h-svh w-full max-w-[1560px] overflow-x-clip px-5 md:px-14">
        <header className="relative z-10 flex items-center justify-between gap-4 pt-6 md:pt-9">
          <div className="flex min-w-0 items-center gap-4">
            <button
              onClick={() => setReport(null)}
              className="fade font-serif text-[30px] leading-none font-bold md:text-[36px]"
              style={{ ["--d" as string]: "0.2s" }}
            >
              Harvest
            </button>
            {report && (
              <span className="fade hidden h-9 items-center rounded-full bg-card px-4 text-[14px] font-medium sm:inline-flex">
                {short(report.wallet)}
              </span>
            )}
          </div>
          <div
            className="harvest-wallet fade"
            style={{ ["--d" as string]: "0.4s" }}
          >
            <WalletMultiButton>
              {connected ? undefined : "Connect wallet"}
            </WalletMultiButton>
          </div>
        </header>

        <section className="relative grid min-h-[calc(100svh-96px)] grid-cols-1 min-[900px]:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
          {/* the fern: right column on wide screens, on top on phones */}
          <div
            ref={stageRef}
            className={
              phoneHero
                ? "absolute top-[20svh] right-[-30%] h-[76svh] w-[96%]"
                : "relative order-first h-[54svh] min-[900px]:sticky min-[900px]:top-0 min-[900px]:order-last min-[900px]:h-svh"
            }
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
            <svg
              className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
              aria-hidden="true"
            >
              {!results && (
                <>
                  {/* wide: the label sits right and points at a right-hand leaf; phones: left, at a left-hand leaf */}
                  <line
                    data-leaf={wide ? 1 : 2}
                    data-label="withered"
                    stroke={INK}
                    strokeWidth={1.5}
                    style={{ opacity: 0 }}
                  />
                  <circle
                    data-leaf={wide ? 1 : 2}
                    r={4}
                    fill={INK}
                    style={{ opacity: 0 }}
                  />
                </>
              )}
              {results &&
                wide &&
                pinned.map((b, r) => (
                  <g key={b.token}>
                    <line
                      data-leaf={lossIndex(r)}
                      data-label={`bag-${r}`}
                      stroke={INK}
                      strokeOpacity={0.75}
                      strokeWidth={1.5}
                      style={{ opacity: 0 }}
                    />
                    <circle
                      data-leaf={lossIndex(r)}
                      r={4}
                      fill={INK}
                      style={{ opacity: 0 }}
                    />
                  </g>
                ))}
            </svg>

            {!results && (
              <div
                data-label="withered"
                className={`fade absolute ${wide ? "right-2 bottom-[20%] text-right" : phoneHero ? "top-[50%] right-[80%] text-right whitespace-nowrap" : "top-[44%] left-0"}`}
                style={{ ["--d" as string]: "3.3s" }}
              >
                <p className="font-serif text-[24px] leading-tight font-semibold md:text-[30px]">
                  withered
                </p>
                <p className="text-[14px] font-medium text-loss md:text-[16px]">
                  sell before 31 Dec
                </p>
              </div>
            )}

            {results && wide && (
              <ol className="absolute inset-y-0 right-0 flex w-[30%] flex-col justify-center gap-9 py-10">
                {pinned.map((b, r) => (
                  <Specimen
                    key={b.token}
                    n={r}
                    bag={b}
                    symbol={sym(b.token)}
                    sold={sold.includes(b.token)}
                    onFocus={(on) => setFocus(on ? lossIndex(r) : null)}
                  />
                ))}
              </ol>
            )}
            {results &&
              !wide &&
              pinned.map((b, r) => (
                <span
                  key={b.token}
                  data-pin={lossIndex(r)}
                  className="pointer-events-none absolute top-0 left-0 rounded-full bg-paper/80 px-1.5 text-[15px] font-bold"
                  style={{ opacity: 0 }}
                >
                  {ROMAN[r]}
                </span>
              ))}
          </div>

          <div className="relative z-10 pb-12">
            {!report ? (
              <Landing
                phone={phoneHero}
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
                sold={sold}
                canSell={canSell}
                sym={sym}
                longTail={longTail}
                onSell={setSelling}
                onFocus={(r) =>
                  setFocus(
                    r === null || r >= pinned.length ? null : lossIndex(r),
                  )
                }
                onCsv={downloadCsv}
                onAnother={() => {
                  setReport(null);
                  setWallet("");
                }}
              />
            )}
          </div>
        </section>

        {!report && sectionsDraft && (
          <LandingSections
            daysLeft={<DaysLeft />}
            year={YEAR}
            onStart={() => {
              window.scrollTo({ top: 0, behavior: "smooth" });
              document
                .querySelector<HTMLInputElement>(
                  'input[aria-label="Solana wallet address"]',
                )
                ?.focus({ preventScroll: true });
            }}
            onSample={() => {
              window.scrollTo({ top: 0 });
              setWallet(SAMPLE_WALLET);
              check(SAMPLE_WALLET);
            }}
          />
        )}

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

        {(report || !sectionsDraft) && (
          <footer className="pt-10 pb-12 text-[14px] leading-relaxed text-ink/55">
            <p className="max-w-2xl">
              Data by{" "}
              <a
                className="inklink"
                href="https://www.coingecko.com/en/api"
                target="_blank"
                rel="noreferrer"
              >
                CoinGecko API
              </a>
              . Cost basis is first-in, first-out. This is information to help
              you plan, not tax advice; rules differ by country.
            </p>
          </footer>
        )}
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

const daysLeft = () =>
  Math.max(
    0,
    Math.ceil(
      (new Date(YEAR, 11, 31, 23, 59, 59).getTime() - Date.now()) / 86_400_000,
    ),
  );
const noSubscribe = () => () => {};

function DaysLeft() {
  // the reader's own clock decides the count
  const days = useSyncExternalStore(noSubscribe, daysLeft, () => null);
  return days === null ? (
    <>The last days</>
  ) : (
    <>{days === 1 ? "1 day" : `${days} days`}</>
  );
}

function Landing({
  phone,
  wallet,
  setWallet,
  loading,
  error,
  onCheck,
  onSample,
}: {
  phone: boolean;
  wallet: string;
  setWallet: (s: string) => void;
  loading: boolean;
  error: string | null;
  onCheck: (a: string) => void;
  onSample: () => void;
}) {
  const d = (s: number) => ({ ["--d" as string]: `${s}s` });
  return (
    <div
      className={`flex h-full flex-col ${
        phone ? "min-h-[calc(100svh-96px)] pt-3" : "pt-4 min-[900px]:pt-[11svh]"
      }`}
    >
      <p
        className="pop pill h-9 self-start bg-loss px-4 text-[15px] text-paper"
        style={d(0.5)}
      >
        <DaysLeft /> left in {YEAR}
      </p>
      <h1
        className={`display ${
          phone
            ? "mt-5 text-[min(14vw,74px)] leading-[0.93]"
            : "mt-7 text-[clamp(54px,7.4vw,124px)] leading-[0.98]"
        }`}
      >
        <span className="rise block" style={d(0.7)}>
          Prune the
        </span>
        <span className="rise block" style={d(0.86)}>
          <span className="text-loss">dead</span> leaves
        </span>
        <span className="rise block" style={d(1.02)}>
          before it ends.
        </span>
      </h1>
      <p
        className={`rise ${
          phone
            ? "mt-6 max-w-[54%] text-[16px] leading-[1.45] text-ink/80"
            : "mt-7 max-w-[560px] text-[19px] leading-[1.5] text-ink/80 md:text-[22px]"
        }`}
        style={d(1.4)}
      >
        {phone
          ? "Every trade you made this year, priced by CoinGecko, and the losing bags worth selling before Dec 31."
          : "Every trade you made this year, priced by CoinGecko down to the smallest memecoin, and the losing bags worth selling before December 31."}
      </p>
      <div
        className={`rise ${
          phone
            ? "mt-auto rounded-[24px] border border-ink/15 bg-card/75 p-3 shadow-[0_20px_60px_rgba(0,0,0,0.45)] backdrop-blur-md"
            : "mt-9"
        }`}
        style={d(1.7)}
      >
        <form
          className={`flex max-w-[680px] flex-col gap-3 ${phone ? "" : "sm:flex-row"}`}
          onSubmit={(e) => {
            e.preventDefault();
            if (wallet.trim()) onCheck(wallet.trim());
          }}
        >
          <input
            className={`${phone ? "h-14" : "h-16"} min-w-0 ${phone ? "w-full" : "flex-1"} rounded-[14px] border border-ink/25 ${
              phone ? "bg-paper/70" : "bg-card"
            } px-5 text-[17px] outline-none placeholder:text-ink/45 focus:border-loss`}
            placeholder="Paste a Solana wallet address"
            value={wallet}
            onChange={(e) => setWallet(e.target.value)}
            spellCheck={false}
            aria-label="Solana wallet address"
          />
          <button
            type="submit"
            disabled={loading || !wallet.trim()}
            className={`${phone ? "h-14" : "h-16"} rounded-[14px] bg-loss px-8 text-[17px] font-semibold text-paper transition-colors hover:bg-ink disabled:bg-loss/75 disabled:text-paper/75 disabled:hover:bg-loss/75`}
          >
            {loading ? "Reading your year…" : "Check my year"}
          </button>
        </form>
        <button
          type="button"
          onClick={onSample}
          disabled={loading}
          className={`text-[17px] font-medium hover:text-loss ${phone ? "block w-full py-3 text-center" : "mt-6 self-start"}`}
        >
          or try a sample wallet <span aria-hidden="true">→</span>
        </button>
      </div>
      {error && (
        <p className="mt-6 max-w-[680px] rounded-[14px] border border-loss/60 bg-card px-5 py-4 text-[16px] text-loss">
          {error}
        </p>
      )}
    </div>
  );
}

// the label beside a withered leaf, on wide screens
function Specimen({
  n,
  bag,
  symbol,
  sold,
  onFocus,
}: {
  n: number;
  bag: OpenPosition;
  symbol: string;
  sold: boolean;
  onFocus: (on: boolean) => void;
}) {
  return (
    <li
      data-label={`bag-${n}`}
      className={`rise relative ${sold ? "opacity-40" : ""}`}
      style={{ ["--d" as string]: `${0.25 + n * 0.09}s` }}
      onPointerEnter={() => onFocus(true)}
      onPointerLeave={() => onFocus(false)}
    >
      <p
        className={`text-[20px] leading-none font-bold xl:text-[22px] ${sold ? "line-through" : ""}`}
      >
        <span className="mr-1.5">{ROMAN[n]}.</span>
        {symbol}
      </p>
      <p className="tabular mt-2 text-[16px] font-semibold text-loss">
        {sold ? "Sold, loss booked" : fmtUsd(bag.unrealizedUsd, true)}
      </p>
    </li>
  );
}

function LongTail() {
  return (
    <span
      className="ml-2.5 inline-flex h-6 items-center rounded-full border border-ink/35 px-2.5 align-middle text-[12px] font-medium text-ink/70"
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
    const from = shown.current,
      to = value,
      t0 = performance.now();
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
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
  sold,
  canSell,
  sym,
  longTail,
  onSell,
  onFocus,
  onCsv,
  onAnother,
}: {
  report: Report;
  bags: OpenPosition[];
  sold: string[];
  canSell: boolean;
  sym: (a: string) => string;
  longTail: (a: string) => boolean;
  onSell: (p: OpenPosition) => void;
  onFocus: (rank: number | null) => void;
  onCsv: () => void;
  onAnother: () => void;
}) {
  const s = report.summary;
  const d = (x: number) => ({ ["--d" as string]: `${x}s` });
  const left = bags.filter((b) => !sold.includes(b.token));
  const sellNote = canSell
    ? "Each sale is a Jupiter swap you approve in your wallet."
    : report.source === "coingecko"
      ? "Connect this wallet to sell from here."
      : "Selling is off on sample data.";
  return (
    <div className="pt-4 min-[900px]:pt-[7svh]">
      {report.source === "sample" && (
        <p
          className="fade mb-9 max-w-[720px] rounded-[14px] bg-card px-5 py-4 text-[15px] leading-relaxed text-ink/85"
          style={d(0)}
        >
          <strong className="text-loss">Sample data.</strong> No CoinGecko key
          is set yet, so these trades and prices are made up to show how Harvest
          works. They aren&apos;t this wallet&apos;s real activity.
        </p>
      )}
      <p
        className="rise text-[18px] font-medium text-ink/70 md:text-[22px]"
        style={d(0.05)}
      >
        Your {report.year} so far
      </p>
      <p
        className="rise figure tabular mt-1 text-[clamp(58px,7.6vw,136px)] leading-[1.02]"
        style={d(0.12)}
      >
        <Money value={s.netRealizedUsd} />
      </p>
      <dl className="mt-8 grid max-w-[840px] grid-cols-3 gap-2 sm:gap-3">
        {[
          ["Gains", fmtUsd(s.realizedGainUsd, true), false],
          ["Losses", fmtUsd(s.realizedLossUsd, true), false],
          ["After pruning", fmtUsd(s.netAfterHarvestUsd, true), true],
        ].map(([label, value, accent], i) => (
          <div
            key={label as string}
            className={`rise rounded-[18px] bg-card px-3 py-4 sm:px-5 sm:py-5 ${accent ? "border-2 border-loss" : "border-2 border-transparent"}`}
            style={d(0.25 + i * 0.08)}
          >
            <dt
              className={`text-[13px] font-medium sm:text-[16px] ${accent ? "text-loss" : "text-ink/65"}`}
            >
              {label}
            </dt>
            <dd className="tabular mt-2 text-[16px] leading-none font-bold sm:text-[24px] xl:text-[30px]">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <p
        className="rise mt-4 max-w-[840px] text-[15px] text-ink/60"
        style={d(0.45)}
      >
        {s.trades} trades in {s.tokensTraded} tokens. After pruning is your net
        if you sell every losing bag before Dec 31.
      </p>

      <h2
        className="rise display mt-14 text-[42px] leading-none md:text-[56px]"
        style={d(0.55)}
      >
        {left.length === 0
          ? "Nothing to prune"
          : `${left.length} ${left.length === 1 ? "bag" : "bags"} to prune`}
      </h2>
      <p
        className="rise mt-4 max-w-[720px] text-[18px] leading-relaxed text-ink/75"
        style={d(0.6)}
      >
        {left.length === 0
          ? "Every bag you still hold is worth more than you paid."
          : `Sell before Dec 31 to book ${fmtUsd(
              left.reduce((a, b) => a + (b.unrealizedUsd ?? 0), 0),
              true,
            )} in losses.`}{" "}
        {left.length > 0 && sellNote}
      </p>

      {bags.length > 0 && (
        <ol
          className="rise mt-7 max-w-[840px] border-b border-ink/15"
          style={d(0.7)}
        >
          {bags.map((b, r) => {
            const isSold = sold.includes(b.token);
            return (
              <li
                key={b.token}
                className="flex items-center gap-3 border-t border-ink/15 py-3.5 sm:gap-4"
                onPointerEnter={() => onFocus(r)}
                onPointerLeave={() => onFocus(null)}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-loss text-[13px] font-semibold text-loss">
                  {ROMAN[r] ?? r + 1}
                </span>
                <span
                  className={`min-w-0 flex-1 truncate text-[19px] font-bold sm:text-[22px] ${isSold ? "line-through opacity-50" : ""}`}
                >
                  {sym(b.token)}
                  {longTail(b.token) && <LongTail />}
                </span>
                <span
                  className={`tabular text-[18px] font-semibold text-loss sm:text-[22px] ${isSold ? "opacity-50" : ""}`}
                >
                  {fmtUsd(b.unrealizedUsd, true)}
                </span>
                {isSold ? (
                  <span className="pill h-10 w-[92px] bg-card text-[15px] text-ink/70">
                    Sold
                  </span>
                ) : (
                  <button
                    onClick={() => onSell(b)}
                    disabled={!canSell}
                    title={canSell ? `Sell ${sym(b.token)}` : sellNote}
                    className="pill h-10 w-[92px] bg-ink text-[15px] text-paper hover:bg-loss disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-ink"
                  >
                    Sell
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}

      <div
        className="rise mt-8 max-w-[720px] space-y-2 text-[15px] leading-relaxed text-ink/60"
        style={d(0.8)}
      >
        {s.longTailTokens > 0 && (
          <p>
            {s.longTailTokens} of the {s.tokensTraded} tokens you traded are
            long-tail coins CoinGecko prices from onchain pools.
          </p>
        )}
        {report.warnings.map((w) => (
          <p key={w}>{w}</p>
        ))}
      </div>

      <div className="rise mt-9 flex flex-wrap gap-3" style={d(0.9)}>
        <button
          onClick={onCsv}
          className="pill h-12 bg-ink px-6 text-[16px] text-paper hover:bg-loss"
        >
          Download CSV
        </button>
        <button
          onClick={onAnother}
          className="pill h-12 border border-ink/35 px-6 text-[16px] hover:border-ink"
        >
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
    <span className="font-semibold whitespace-nowrap">
      {sym(addr)}
      {longTail(addr) && <LongTail />}
    </span>
  );
  return (
    <section className="relative z-10 mt-10 border-t border-ink/15 pt-14">
      <h2 className="display text-[42px] leading-none md:text-[56px]">
        The full record
      </h2>

      <h3 className="mt-10 text-[22px] font-bold">
        Losing bags you still hold
      </h3>
      <Table
        head={[
          "Token",
          "Amount",
          "Paid",
          "Worth now",
          "Unrealized",
          "Pool liquidity",
          ...(canSell ? [""] : []),
        ]}
        empty="No open positions below cost."
        rows={bags.map((p) => [
          tokenCell(p.token),
          fmtAmt(p.amount),
          fmtUsd(p.costUsd),
          fmtUsd(p.valueUsd),
          <span key="u" className={`font-semibold ${tone(p.unrealizedUsd)}`}>
            {fmtUsd(p.unrealizedUsd, true)}
          </span>,
          fmtUsd(p.reserveUsd),
          ...(canSell
            ? [
                sold.includes(p.token) ? (
                  <span key="s" className="font-semibold text-ink/60">
                    Sold
                  </span>
                ) : (
                  <button
                    key="s"
                    onClick={() => onSell(p)}
                    className="pill h-9 bg-ink px-5 text-[14px] text-paper hover:bg-loss"
                  >
                    Sell
                  </button>
                ),
              ]
            : []),
        ])}
      />

      <div className="mt-14 flex flex-wrap items-center justify-between gap-4">
        <h3 className="text-[22px] font-bold">Sold in {report.year}</h3>
        <button
          onClick={onCsv}
          className="pill h-11 border border-ink/35 px-5 text-[15px] hover:border-ink"
        >
          Download CSV
        </button>
      </div>
      <Table
        head={[
          "Date sold",
          "Token",
          "Amount",
          "Proceeds",
          "Cost",
          "Gain / loss",
          "Held",
        ]}
        empty="No sales this year."
        rows={report.disposals.map((d) => [
          <span key="d" className="whitespace-nowrap text-ink/75">
            {d.time.slice(0, 10)}
          </span>,
          tokenCell(d.token),
          fmtAmt(d.amount),
          fmtUsd(d.proceedsUsd),
          d.costUsd === null ? (
            <span key="c" className="text-ink/50">
              unknown
            </span>
          ) : (
            fmtUsd(d.costUsd)
          ),
          <span
            key="g"
            className={`font-semibold ${d.gainUsd !== null && d.gainUsd > 0 ? "text-gain" : tone(d.gainUsd)}`}
          >
            {fmtUsd(d.gainUsd, true)}
            {d.unmatchedAmount > 0 && d.costUsd !== null ? " *" : ""}
          </span>,
          d.holdingDays === null ? "—" : `${d.holdingDays}d`,
        ])}
      />
    </section>
  );
}

function Table({
  head,
  rows,
  empty,
}: {
  head: string[];
  rows: React.ReactNode[][];
  empty: string;
}) {
  if (rows.length === 0)
    return <p className="mt-4 text-[16px] text-ink/60">{empty}</p>;
  return (
    <div className="mt-5 overflow-x-auto rounded-[18px] bg-card px-5">
      <table className="tabular w-full min-w-[720px] text-[15px]">
        <thead>
          <tr className="border-b border-ink/15 text-left">
            {head.map((h, i) => (
              <th
                key={h || i}
                className={`py-4 pr-5 text-[13px] font-semibold text-ink/55 ${i > 1 ? "text-right" : ""}`}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-ink/10 last:border-b-0">
              {r.map((c, j) => (
                <td
                  key={j}
                  className={`py-3.5 pr-5 ${j > 1 ? "text-right" : ""}`}
                >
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
