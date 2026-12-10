"use client";

import { useCallback, useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { VersionedTransaction } from "@solana/web3.js";
import type { OpenPosition } from "@/lib/types";

interface Quote {
  outputSymbol: string;
  inUnits: number;
  outUnits: number;
  coingeckoValueUsd: number | null;
  jupiterValueUsd: number | null;
  diffPct: number | null;
  priceImpactPct: number | null;
  slippageBps: number | null;
  transaction: string | null;
  requestId: string;
  note: string | null;
}

type Stage = "quoting" | "ready" | "signing" | "sending" | "done" | "error";

// A route paying this much less than CoinGecko's value gets a warning before signing.
const WARN_BELOW_PCT = -3;

const usd = (n: number | null) =>
  n == null ? "—" : n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
const num = (n: number) => n.toLocaleString("en-US", { maximumSignificantDigits: 6 });

function fromB64(s: string) {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}
function toB64(bytes: Uint8Array) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

export function SellDialog({
  position,
  symbol,
  wallet,
  onClose,
  onSold,
}: {
  position: OpenPosition;
  symbol: string;
  wallet: string;
  onClose: () => void;
  onSold: () => void;
}) {
  const { signTransaction } = useWallet();
  const [stage, setStage] = useState<Stage>("quoting");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [signature, setSignature] = useState<string | null>(null);

  const fetchQuote = useCallback(async (): Promise<Quote> => {
    const res = await fetch("/api/sell/quote", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ wallet, mint: position.token, amountRaw: position.amountRaw, decimals: position.decimals }),
    });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error ?? `Quote failed (${res.status})`);
    return body as Quote;
  }, [wallet, position.token, position.amountRaw, position.decimals]);

  const applyQuote = useCallback((p: Promise<Quote>) => {
    p.then(
      (q) => {
        setQuote(q);
        setStage("ready");
      },
      (e) => {
        setError(e instanceof Error ? e.message : String(e));
        setStage("error");
      },
    );
  }, []);

  // first quote when the dialog opens (stage starts at "quoting")
  useEffect(() => {
    applyQuote(fetchQuote());
  }, [fetchQuote, applyQuote]);

  function loadQuote() {
    setStage("quoting");
    setError(null);
    applyQuote(fetchQuote());
  }

  async function signAndSell() {
    if (!quote?.transaction || !signTransaction) return;
    setError(null);
    try {
      setStage("signing");
      const tx = VersionedTransaction.deserialize(fromB64(quote.transaction));
      const signed = await signTransaction(tx); // the user approves or rejects this in their wallet
      setStage("sending");
      const res = await fetch("/api/sell/execute", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ signedTransaction: toB64(signed.serialize()), requestId: quote.requestId }),
      });
      const body = await res.json();
      if (!res.ok || body.status !== "Success") throw new Error(body.error ?? `Swap failed${body.code ? ` (code ${body.code})` : ""}`);
      setSignature(body.signature ?? null);
      setStage("done");
      onSold();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStage("ready"); // quote is still on screen; the user can get a fresh one and retry
    }
  }

  const warn = quote?.diffPct != null && quote.diffPct < WARN_BELOW_PCT;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
        <div className="flex items-start justify-between">
          <h3 className="text-lg font-semibold">Sell {symbol}</h3>
          <button onClick={onClose} className="text-zinc-500" aria-label="Close">
            ✕
          </button>
        </div>

        {stage === "quoting" && <p className="mt-4 text-sm text-zinc-500">Getting a Jupiter quote and checking it against CoinGecko…</p>}

        {quote && stage !== "quoting" && (
          <div className="mt-4 space-y-3 text-sm">
            <p>
              Sell <strong>{num(quote.inUnits)} {symbol}</strong> for about{" "}
              <strong>
                {num(quote.outUnits)} {quote.outputSymbol}
              </strong>{" "}
              through Jupiter.
            </p>
            <dl className="tabular grid grid-cols-2 gap-y-1 rounded-lg bg-zinc-50 p-3">
              <dt className="text-zinc-500">CoinGecko value</dt>
              <dd className="text-right">{usd(quote.coingeckoValueUsd)}</dd>
              <dt className="text-zinc-500">Jupiter pays</dt>
              <dd className="text-right">{usd(quote.jupiterValueUsd)}</dd>
              <dt className="text-zinc-500">Difference</dt>
              <dd className={`text-right font-medium ${warn ? "text-loss" : ""}`}>
                {quote.diffPct == null ? "—" : `${quote.diffPct >= 0 ? "+" : ""}${quote.diffPct.toFixed(2)}%`}
              </dd>
              <dt className="text-zinc-500">Price impact</dt>
              <dd className="text-right">{quote.priceImpactPct == null ? "—" : `${Math.abs(quote.priceImpactPct).toFixed(2)}%`}</dd>
              <dt className="text-zinc-500">Max slippage</dt>
              <dd className="text-right">{quote.slippageBps == null ? "—" : `${(quote.slippageBps / 100).toFixed(2)}%`}</dd>
            </dl>
            {warn && (
              <p className="rounded-lg bg-red-50 p-3 text-loss">
                Jupiter&apos;s route pays {Math.abs(quote.diffPct!).toFixed(1)}% less than CoinGecko&apos;s price for this bag. Thin
                liquidity is the usual cause. Selling in smaller amounts may get a better price.
              </p>
            )}
            {quote.note && <p className="text-amber-800">{quote.note}</p>}
            <p className="text-xs text-zinc-500">
              Your wallet shows the transaction before anything happens. Harvest never holds your keys. Prices: CoinGecko API.
              Quotes expire within a minute.
            </p>
          </div>
        )}

        {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-loss">{error}</p>}

        {stage === "done" ? (
          <div className="mt-4 space-y-3 text-sm">
            <p className="font-medium text-harvest">Sold. Your numbers below are refreshing.</p>
            {signature && (
              <a className="underline" href={`https://solscan.io/tx/${signature}`} target="_blank" rel="noreferrer">
                View transaction on Solscan
              </a>
            )}
            <button onClick={onClose} className="block w-full rounded-lg border border-zinc-300 px-4 py-2 font-medium">
              Close
            </button>
          </div>
        ) : (
          <div className="mt-5 flex gap-2">
            <button
              onClick={loadQuote}
              disabled={stage === "quoting" || stage === "signing" || stage === "sending"}
              className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium disabled:opacity-50"
            >
              New quote
            </button>
            <button
              onClick={signAndSell}
              disabled={stage !== "ready" || !quote?.transaction || !signTransaction}
              className="flex-1 rounded-lg bg-harvest px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {stage === "signing" ? "Approve in your wallet…" : stage === "sending" ? "Sending…" : "Review and sign in wallet"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
