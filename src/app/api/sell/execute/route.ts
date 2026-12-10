import { executeOrder, JupiterError } from "@/lib/jupiter";

/**
 * Hands a transaction the user already signed in their own wallet to Jupiter for landing.
 * Harvest never holds keys and cannot sign; this only relays the signed bytes.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const signedTransaction = String(body?.signedTransaction ?? "");
  const requestId = String(body?.requestId ?? "");
  if (!signedTransaction || !requestId || !/^[A-Za-z0-9+/=]+$/.test(signedTransaction)) {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  try {
    return Response.json(await executeOrder(signedTransaction, requestId));
  } catch (e) {
    console.error(e);
    return Response.json({ error: e instanceof Error ? e.message : "Execute failed." }, { status: e instanceof JupiterError ? 502 : 500 });
  }
}
