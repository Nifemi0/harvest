"use client";

// The rest of the landing page under the hero: how it works, what it finds, why before 31 Dec,
// what Harvest never touches, a last call to check your year, and a full footer.
import type { ReactNode } from "react";

type Props = {
  /** the days-left count, worded ("21 days") */
  daysLeft: ReactNode;
  year: number;
  onStart: () => void;
  onSample: () => void;
};

export function LandingSections({ daysLeft, year, onStart, onSample }: Props) {
  return (
    <>
      <Section n="01" label="How it works" id="how">
        <h2 className="display max-w-[14ch] text-[clamp(40px,5.4vw,84px)] leading-[0.98]">
          Three steps, about a minute.
        </h2>
        <ol className="mt-12 grid gap-3 md:mt-16 md:grid-cols-3 md:gap-4">
          {[
            [
              "i",
              "Paste a Solana wallet",
              "Your own address or any public one. No sign-up, nothing to install, nothing to sign.",
            ],
            [
              "ii",
              "Every trade gets priced",
              "CoinGecko's onchain data prices each swap at the moment it happened, down to memecoins that trade in a single pool.",
            ],
            [
              "iii",
              "Prune the dead leaves",
              "See which bags are under water and sell each one in a Jupiter swap you approve in your own wallet.",
            ],
          ].map(([num, title, body]) => (
            <li
              key={num}
              className="flex flex-col rounded-[24px] bg-card p-6 md:min-h-[300px] md:p-8"
            >
              <span className="figure text-[44px] leading-none text-loss md:text-[72px]">
                {num}
              </span>
              <h3 className="mt-auto pt-5 font-serif text-[24px] leading-tight font-bold md:pt-10 md:text-[28px]">
                {title}
              </h3>
              <p className="mt-3 text-[16px] leading-relaxed text-ink/70 md:text-[17px]">
                {body}
              </p>
            </li>
          ))}
        </ol>
      </Section>

      <Section n="02" label="What it finds" id="finds">
        <div className="grid items-center gap-12 min-[900px]:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] min-[900px]:gap-20">
          <div>
            <h2 className="display max-w-[12ch] text-[clamp(40px,5.4vw,84px)] leading-[0.98]">
              Your whole year on one page.
            </h2>
            <ul className="mt-10 border-b border-ink/15">
              {[
                [
                  "Net gain or loss",
                  `for ${year}, worked out first-in, first-out`,
                ],
                [
                  "Losing bags you still hold",
                  "ranked by how much they're down",
                ],
                ["Every sale", "with its cost, gain and how long you held it"],
                ["A CSV", "ready for your tax app or accountant"],
              ].map(([k, v]) => (
                <li
                  key={k}
                  className="flex flex-col gap-1 border-t border-ink/15 py-4 sm:flex-row sm:items-baseline sm:gap-4"
                >
                  <span className="text-[18px] font-semibold sm:w-[46%] sm:shrink-0">
                    {k}
                  </span>
                  <span className="text-[16px] text-ink/65">{v}</span>
                </li>
              ))}
            </ul>
          </div>
          <SampleCard year={year} />
        </div>
      </Section>

      <Section n="03" label={`Why before 31 Dec`} id="why">
        <div className="grid items-end gap-10 min-[900px]:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] min-[900px]:gap-20">
          <p className="display text-[clamp(96px,17vw,280px)] leading-[0.82] text-loss">
            31
            <br />
            Dec
          </p>
          <div className="pb-2">
            <span className="pill h-9 bg-ink px-4 text-[15px] text-paper">
              {daysLeft} left
            </span>
            <h2 className="mt-6 font-serif text-[30px] leading-[1.1] font-bold md:text-[40px]">
              A loss only counts in the year you sell.
            </h2>
            <p className="mt-5 text-[17px] leading-relaxed text-ink/75 md:text-[19px]">
              Where the tax year ends on 31 December, selling a losing bag
              before then can set that loss against this year&apos;s gains. Hold
              it into January and it waits a whole year.
            </p>
            <p className="mt-5 text-[14px] leading-relaxed text-ink/50">
              Rules differ by country. Harvest helps you plan; it isn&apos;t tax
              advice.
            </p>
          </div>
        </div>
      </Section>

      <Section n="04" label="Your keys stay yours" id="trust">
        <h2 className="display max-w-[16ch] text-[clamp(40px,5.4vw,84px)] leading-[0.98]">
          Read-only until you say sell.
        </h2>
        <div className="mt-12 grid border-t border-ink/15 md:mt-16 md:grid-cols-3">
          {[
            [
              "Nothing to connect to look",
              "Paste an address and read. Harvest never asks for a seed phrase or a signature to show your year.",
            ],
            [
              "Your wallet signs every sale",
              "Sales are Jupiter swaps built for you and approved in your own wallet. Harvest never holds your keys or funds.",
            ],
            [
              "Prices you can trace",
              "Every price comes from CoinGecko's onchain pools, with each pool's liquidity shown beside it.",
            ],
          ].map(([title, body], i) => (
            <div
              key={title}
              className={`border-b border-ink/15 py-8 md:border-b-0 md:py-10 ${i > 0 ? "md:border-l md:pl-10" : ""} ${i < 2 ? "md:pr-10" : ""}`}
            >
              <span className="block h-2.5 w-2.5 rounded-full bg-loss" />
              <h3 className="mt-6 font-serif text-[24px] leading-tight font-bold">
                {title}
              </h3>
              <p className="mt-3 text-[16px] leading-relaxed text-ink/70">
                {body}
              </p>
            </div>
          ))}
        </div>
      </Section>

      <section className="relative mt-8 overflow-hidden rounded-[32px] bg-card px-6 py-16 md:px-16 md:py-24">
        {/* eslint-disable-next-line @next/next/no-img-element -- a decorative still of the fern */}
        <img
          src="/fern/fern-3.png"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-[-14%] h-[135%] max-w-none -translate-y-1/2 opacity-60 mix-blend-lighten md:right-[2%] md:opacity-90"
        />
        <div className="relative max-w-[640px]">
          <span className="pill h-9 bg-loss px-4 text-[15px] text-paper">
            {daysLeft} left in {year}
          </span>
          <h2 className="display mt-6 text-[clamp(48px,7vw,112px)] leading-[0.95]">
            Prune before it ends.
          </h2>
          <p className="mt-5 max-w-[460px] text-[17px] leading-relaxed text-ink/75 md:text-[19px]">
            Find the losing bags in your wallet and decide what to sell while
            there&apos;s still time.
          </p>
          <div className="mt-9 flex flex-col gap-4 sm:flex-row sm:items-center">
            <button
              onClick={onStart}
              className="pill h-14 bg-loss px-8 text-[17px] text-paper hover:bg-ink"
            >
              Check my year
            </button>
            <button
              onClick={onSample}
              className="text-[17px] font-medium hover:text-loss"
            >
              or try a sample wallet <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      </section>

      <footer className="mt-20 border-t border-ink/15 pt-12 pb-14">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-[1.2fr_1fr_1fr_1fr]">
          <div className="col-span-2 md:col-span-1">
            <p className="font-serif text-[30px] leading-none font-bold">
              Harvest
            </p>
            <p className="mt-3 max-w-[260px] text-[15px] leading-relaxed text-ink/60">
              A year-end gains check for Solana traders.
            </p>
          </div>
          <FooterCol title="Page">
            <a href="#how" className="hover:text-loss">
              How it works
            </a>
            <a href="#finds" className="hover:text-loss">
              What it finds
            </a>
            <a href="#why" className="hover:text-loss">
              Why before 31 Dec
            </a>
            <a href="#trust" className="hover:text-loss">
              Your keys
            </a>
          </FooterCol>
          <FooterCol title="Built on">
            <a
              className="hover:text-loss"
              href="https://www.coingecko.com/en/api"
              target="_blank"
              rel="noreferrer"
            >
              CoinGecko API
            </a>
            <a
              className="hover:text-loss"
              href="https://jup.ag"
              target="_blank"
              rel="noreferrer"
            >
              Jupiter
            </a>
            <a
              className="hover:text-loss"
              href="https://solana.com"
              target="_blank"
              rel="noreferrer"
            >
              Solana
            </a>
          </FooterCol>
          <FooterCol title="Made for">
            <span>CoinGecko × Superteam</span>
            <span>Long Tail hackathon</span>
          </FooterCol>
        </div>
        <p className="mt-12 max-w-3xl text-[14px] leading-relaxed text-ink/45">
          Cost basis is first-in, first-out. This is information to help you
          plan, not tax advice; rules differ by country.
        </p>
      </footer>
    </>
  );
}

function Section({
  n,
  label,
  id,
  children,
}: {
  n: string;
  label: string;
  id: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className="scroll-mt-6 border-t border-ink/15 py-20 md:py-32"
    >
      <p className="mb-10 flex items-center gap-3 text-[14px] font-semibold tracking-[0.08em] text-ink/60 uppercase md:mb-14">
        <span className="text-loss">{n}</span>
        <span className="h-px w-8 bg-ink/30" />
        {label}
      </p>
      {children}
    </section>
  );
}

function FooterCol({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div>
      <p className="text-[13px] font-semibold tracking-[0.08em] text-ink/45 uppercase">
        {title}
      </p>
      <div className="mt-4 flex flex-col gap-2.5 text-[16px] text-ink/80">
        {children}
      </div>
    </div>
  );
}

// an illustration of the results, with made-up numbers, labelled as such
function SampleCard({ year }: { year: number }) {
  const rows: [string, string, boolean][] = [
    ["SOL", "−$2,051.52", false],
    ["GLORP", "−$231.91", true],
    ["CHAD", "−$81.85", true],
  ];
  return (
    <div className="relative rounded-[28px] border border-ink/12 bg-card p-5 shadow-[0_30px_80px_rgba(0,0,0,0.45)] md:p-8">
      <div className="flex items-center justify-between">
        <p className="text-[15px] font-medium text-ink/65">
          Your {year} so far
        </p>
        <span className="rounded-full border border-ink/25 px-2.5 py-0.5 text-[12px] font-medium text-ink/60">
          sample
        </span>
      </div>
      <p className="figure tabular mt-1 text-[clamp(44px,5vw,72px)] leading-[1.05]">
        +$8,784.62
      </p>
      <div className="mt-5 grid grid-cols-3 gap-2">
        {[
          ["Gains", "+$15,392"],
          ["Losses", "−$6,608"],
          ["After pruning", "+$6,356"],
        ].map(([k, v], i) => (
          <div
            key={k}
            className={`rounded-[14px] bg-paper/70 px-3 py-3 ${i === 2 ? "border border-loss" : ""}`}
          >
            <p
              className={`text-[12px] font-medium md:text-[13px] ${i === 2 ? "text-loss" : "text-ink/60"}`}
            >
              {k}
            </p>
            <p className="tabular mt-1.5 text-[15px] font-bold md:text-[18px]">
              {v}
            </p>
          </div>
        ))}
      </div>
      <p className="mt-7 font-serif text-[22px] font-bold">3 bags to prune</p>
      <ol className="mt-3 border-b border-ink/12">
        {rows.map(([s, v, tail], r) => (
          <li
            key={s}
            className="flex items-center gap-3 border-t border-ink/12 py-3"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-loss text-[12px] font-semibold text-loss">
              {["i", "ii", "iii"][r]}
            </span>
            <span className="min-w-0 flex-1 truncate text-[17px] font-bold">
              {s}
              {tail && (
                <span className="ml-2 inline-flex h-5 items-center rounded-full border border-ink/35 px-2 align-middle text-[11px] font-medium text-ink/65">
                  long tail
                </span>
              )}
            </span>
            <span className="tabular text-[16px] font-semibold text-loss">
              {v}
            </span>
            <span className="pill h-8 w-[64px] bg-ink text-[13px] text-paper">
              Sell
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
