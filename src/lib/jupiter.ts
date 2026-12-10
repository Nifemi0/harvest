// Jupiter Swap API v2: /order returns a quote plus an unsigned transaction for the taker;
// the user signs it in their wallet and we hand it to /execute.
// https://developers.jup.ag/docs/swap/order-and-execute
// Works without a key at 0.5 requests a second; set JUPITER_API_KEY for the free tier's 1 RPS.
const BASE = "https://api.jup.ag/swap/v2";

export const SOL_MINT = "So11111111111111111111111111111111111111112";
export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

export class JupiterError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

function headers(json = false): HeadersInit {
  const h: Record<string, string> = { accept: "application/json" };
  if (json) h["content-type"] = "application/json";
  const key = process.env.JUPITER_API_KEY?.trim();
  if (key) h["x-api-key"] = key;
  return h;
}

export interface JupiterOrder {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  otherAmountThreshold?: string;
  slippageBps?: number;
  /** percentage points */
  priceImpact?: number | string;
  swapUsdValue?: number | string;
  /** base64 versioned transaction, unsigned by the taker; missing when Jupiter can't build one */
  transaction: string | null;
  requestId: string;
  lastValidBlockHeight?: number | string;
  errorMessage?: string;
  error?: string;
}

export async function getOrder(p: { inputMint: string; outputMint: string; amount: string; taker: string }): Promise<JupiterOrder> {
  const url = new URL(`${BASE}/order`);
  url.searchParams.set("inputMint", p.inputMint);
  url.searchParams.set("outputMint", p.outputMint);
  url.searchParams.set("amount", p.amount);
  url.searchParams.set("taker", p.taker);
  const res = await fetch(url, { headers: headers() });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new JupiterError(`Jupiter ${res.status}: ${body.error ?? body.errorMessage ?? JSON.stringify(body).slice(0, 200)}`, res.status);
  return body as JupiterOrder;
}

export interface JupiterExecuteResult {
  status: "Success" | "Failed" | string;
  signature?: string;
  code?: number;
  error?: string;
}

export async function executeOrder(signedTransaction: string, requestId: string): Promise<JupiterExecuteResult> {
  const res = await fetch(`${BASE}/execute`, {
    method: "POST",
    headers: headers(true),
    body: JSON.stringify({ signedTransaction, requestId }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new JupiterError(`Jupiter ${res.status}: ${body.error ?? JSON.stringify(body).slice(0, 200)}`, res.status);
  return body as JupiterExecuteResult;
}
