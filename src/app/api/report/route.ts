import { CoinGeckoError } from "@/lib/coingecko";
import { buildReport, isSolanaAddress } from "@/lib/report";

export const maxDuration = 60;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const wallet = (url.searchParams.get("wallet") ?? "").trim();
  const year = Number(url.searchParams.get("year") ?? new Date().getUTCFullYear());

  if (!isSolanaAddress(wallet)) {
    return Response.json({ error: "That doesn't look like a Solana wallet address." }, { status: 400 });
  }
  if (!Number.isInteger(year) || year < 2020 || year > 2100) {
    return Response.json({ error: "Invalid year." }, { status: 400 });
  }

  try {
    return Response.json(await buildReport(wallet, year));
  } catch (e) {
    const status = e instanceof CoinGeckoError ? (e.status === 429 ? 429 : 502) : 500;
    console.error(e);
    return Response.json({ error: e instanceof Error ? e.message : "Something went wrong." }, { status });
  }
}
