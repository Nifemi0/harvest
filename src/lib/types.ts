// Raw shape of one item from GET /onchain/networks/{network}/wallets/{address}/trades.
// CoinGecko returns numbers as strings.
export interface RawWalletTrade {
  id: string;
  type: "trade";
  attributes: {
    pool_address: string;
    pool_dex: string;
    block_number: number;
    block_timestamp: string;
    tx_hash: string;
    tx_from_address: string;
    kind: "buy" | "sell";
    from_token_address: string;
    to_token_address: string;
    from_token_amount: string;
    to_token_amount: string;
    price_from_in_usd: string | null;
    price_to_in_usd: string | null;
    volume_in_usd: string | null;
    is_anomalous: boolean;
  };
}

export interface TokenMeta {
  address: string;
  symbol: string;
  name: string;
  /** null when CoinGecko has no main-site listing for it: the long tail tax apps struggle to price */
  coingeckoCoinId: string | null;
  /** token logo from CoinGecko's onchain data; null when it has none */
  imageUrl?: string | null;
}

/** One swap, normalized: the wallet gave up `from` and received `to`. */
export interface Swap {
  txHash: string;
  time: string; // ISO
  dex: string;
  fromToken: string;
  fromAmount: number;
  toToken: string;
  toAmount: number;
  /** USD value of the swap, used as proceeds for `from` and cost for `to` */
  valueUsd: number | null;
}

export interface Disposal {
  txHash: string;
  time: string;
  token: string;
  amount: number;
  proceedsUsd: number;
  /** null for the part of the sale with no known purchase (received by transfer, or bought before history starts) */
  costUsd: number | null;
  gainUsd: number | null;
  acquiredFirst: string | null; // ISO date of earliest lot used
  holdingDays: number | null;
  unmatchedAmount: number;
}

export interface OpenPosition {
  token: string;
  amount: number;
  amountRaw: string;
  decimals: number;
  costUsd: number;
  priceUsd: number | null;
  valueUsd: number | null;
  /** over the part of the holding with a known cost; null when none of it has one */
  unrealizedUsd: number | null;
  /** held amount with no purchase in the loaded history (received by transfer, airdrop, or bought earlier) */
  unknownCostAmount: number;
  /** total liquidity across the token's pools, from CoinGecko */
  reserveUsd: number | null;
}

export interface Report {
  wallet: string;
  year: number;
  source: "coingecko" | "sample";
  generatedAt: string;
  historyFrom: string;
  historyTo: string;
  tokens: Record<string, TokenMeta>;
  summary: {
    trades: number;
    tokensTraded: number;
    longTailTokens: number;
    realizedGainUsd: number;
    realizedLossUsd: number;
    netRealizedUsd: number;
    disposalsMissingCost: number;
    losingBags: number;
    harvestableLossUsd: number;
    netAfterHarvestUsd: number;
  };
  disposals: Disposal[];
  positions: OpenPosition[];
  warnings: string[];
}
