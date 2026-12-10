import { CoinGeckoError, fetchTokenPrices, proKey } from "@/lib/coingecko";
import { getOrder, JupiterError, SOL_MINT, USDC_MINT } from "@/lib/jupiter";
import { isSolanaAddress } from "@/lib/report";

// SOL needed for fees and rent stays in the wallet when selling SOL itself
const KEEP_LAMPORTS = BigInt(10_000_000); // 0.01 SOL

/**
 * Quote for selling a whole bag, checked against CoinGecko.
 * Body: { wallet, mint, amountRaw, decimals }. Sells into SOL (or into USDC when the bag is SOL).
 * Returns Jupiter's unsigned transaction for the wallet to sign; nothing is signed or sent here.
 */
export async function POST(request: Request) {
  if (!proKey()) return Response.json({ error: "Selling needs live CoinGecko data; this deployment runs on sample data." }, { status: 400 });

  const body = await request.json().catch(() => null);
  const wallet = String(body?.wallet ?? "");
  const mint = String(body?.mint ?? "");
  const decimals = Number(body?.decimals);
  let amount: bigint;
  try {
    amount = BigInt(String(body?.amountRaw ?? ""));
  } catch {
    return Response.json({ error: "Invalid amount." }, { status: 400 });
  }
  if (!isSolanaAddress(wallet) || !isSolanaAddress(mint) || !Number.isInteger(decimals) || decimals < 0 || decimals > 18) {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }

  const outputMint = mint === SOL_MINT ? USDC_MINT : SOL_MINT;
  if (mint === SOL_MINT) amount -= KEEP_LAMPORTS;
  if (amount <= BigInt(0)) return Response.json({ error: "Nothing to sell after keeping SOL for fees." }, { status: 400 });

  try {
    const [order, prices] = await Promise.all([
      getOrder({ inputMint: mint, outputMint, amount: amount.toString(), taker: wallet }),
      fetchTokenPrices([mint, outputMint]),
    ]);
    const outDecimals = outputMint === SOL_MINT ? 9 : 6;
    const inUnits = Number(order.inAmount ?? amount.toString()) / 10 ** decimals;
    const outUnits = Number(order.outAmount) / 10 ** outDecimals;
    const inPrice = prices[mint]?.priceUsd ?? null;
    const outPrice = prices[outputMint]?.priceUsd ?? null;
    // What CoinGecko says the bag is worth, and what Jupiter's route pays, both in USD at CoinGecko prices
    const coingeckoValueUsd = inPrice == null ? null : inUnits * inPrice;
    const jupiterValueUsd = outPrice == null ? null : outUnits * outPrice;
    const diffPct =
      coingeckoValueUsd && jupiterValueUsd != null ? ((jupiterValueUsd - coingeckoValueUsd) / coingeckoValueUsd) * 100 : null;

    return Response.json({
      inputMint: mint,
      outputMint,
      outputSymbol: outputMint === SOL_MINT ? "SOL" : "USDC",
      inUnits,
      outUnits,
      coingeckoValueUsd,
      jupiterValueUsd,
      diffPct,
      priceImpactPct: order.priceImpact == null ? null : Number(order.priceImpact),
      slippageBps: order.slippageBps ?? null,
      transaction: order.transaction,
      requestId: order.requestId,
      note: order.transaction ? null : (order.errorMessage ?? order.error ?? "Jupiter returned no transaction."),
      reserveUsd: prices[mint]?.reserveUsd ?? null,
    });
  } catch (e) {
    console.error(e);
    const status = e instanceof JupiterError || e instanceof CoinGeckoError ? 502 : 500;
    return Response.json({ error: e instanceof Error ? e.message : "Quote failed." }, { status });
  }
}
