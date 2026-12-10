# Harvest

**Your Solana gains for the year, before Dec 31.**

Solana traders make hundreds of swaps in tokens that tax apps can't price. Harvest reads a wallet's swap history,
prices every trade with CoinGecko's onchain data (long-tail memecoins included), and shows:

- realized gains and losses for the tax year, first-in, first-out;
- the losing bags you still hold, and what your net would be if you sold them before Dec 31;
- a CSV of every sale (date acquired, date sold, proceeds, cost, gain) to hand to your tax app.

Built for the CoinGecko x Superteam **Long Tail** hackathon, Consumer Apps track.

> Harvest is information to help you plan. It is not tax advice, and rules differ by country.

## Status

Work in progress (started Dec 10, 2026). Working now: wallet address input, gains summary, losing-bags table,
realized-gains table and CSV export, with a built-in sample wallet. Coming next: Phantom connect and a
user-signed Jupiter sell for each losing bag.

## Run it

```bash
npm install
cp .env.example .env   # add COINGECKO_PRO_API_KEY, or leave it empty to use sample data
npm run dev            # http://localhost:3000
npm test
```

Without a key, every wallet shows the built-in **sample data**, labelled as such on screen. The memecoins and prices
in it are made up.

## How CoinGecko API is used

All pricing comes from CoinGecko's onchain (GeckoTerminal) endpoints on the `solana` network, called from the
server so the key never reaches the browser:

| Endpoint | Used for |
| --- | --- |
| `GET /onchain/networks/solana/wallets/{address}/trades` | Every swap in the year, with the USD value of both sides. Walked in 30-day windows with cursor paging. |
| `GET /onchain/simple/networks/solana/token_price/{addresses}` | Current price and pool liquidity of each bag still held. |
| `GET /onchain/networks/solana/tokens/multi/{addresses}` | Names, symbols, and whether a token is listed on CoinGecko's main site (the "long tail" tag). |

The wallet endpoints need the Analyst plan or above.

## How Solana is used

Harvest reads a Solana wallet's onchain swap history. Wallet connect and a user-signed sell transaction through
Jupiter are in progress.

## How gains are worked out

- Each swap is a sale of the token given up and a purchase of the token received, both at the swap's USD value.
- Dollar stablecoins (USDC, USDT, USD1, USDG, PYUSD and others, matched by CoinGecko coin id) count as dollars.
- Cost basis is first-in, first-out per token.
- A sale of tokens with no purchase in the loaded history (received by transfer, or bought before the history
  start) is flagged. Its gain is left out until a cost is known. Trades load from July 1 of the previous year by
  default, so late-2025 buys have a cost; set `HISTORY_START` to change that.
- Trades CoinGecko flags as anomalous are left out.

Data by [CoinGecko API](https://www.coingecko.com/en/api).
