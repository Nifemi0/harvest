# Harvest

**Your Solana gains for the year, before Dec 31.**

Solana traders make hundreds of swaps in tokens that tax apps can't price. Harvest reads a wallet's swap history,
prices every trade with CoinGecko's onchain data (long-tail memecoins included), and shows:

- realized gains and losses for the tax year, first-in, first-out;
- the losing bags you still hold, and what your net would be if you sold them before Dec 31;
- a CSV of every sale (date acquired, date sold, proceeds, cost, gain) to hand to your tax app;
- a Sell button on each losing bag: a Jupiter quote checked against CoinGecko's price, signed in your own wallet.

Built for the CoinGecko x Superteam **Long Tail** hackathon, Consumer Apps track.

> Harvest is information to help you plan. It is not tax advice, and rules differ by country.

**Live app:** https://harvest-nifemi0s-projects.vercel.app (no sign-up; paste any Solana address or try the sample wallet)

## Screenshots

| Landing | A wallet's year |
| --- | --- |
| ![Landing page with the fern and wallet box](docs/screenshots/landing.png) | ![Gains summary and losing bags to prune](docs/screenshots/report.png) |

![Losing bags you still hold and every sale in 2026](docs/screenshots/record.png)

Screenshots show the built-in sample wallet, which is labelled as sample data in the app.

## Status

Built solo for the hackathon, Dec 10 to 15, 2026. Working: a landing page with a live 3D fern (a still image where
WebGL is off), Phantom (or any Wallet Standard wallet) connect or a pasted address, gains summary, losing bags from
the wallet's real balances, realized-gains table, CSV export, and a user-signed Jupiter sell for each losing bag.
A built-in sample wallet runs without a key.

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
| `GET /onchain/wallets/{address}/balances` | What the wallet holds now, with price and pool liquidity: the losing bags. |
| `GET /onchain/simple/networks/solana/token_price/{addresses}` | Prices the bag and the SOL it would be sold for, to check Jupiter's quote before signing. |
| `GET /onchain/networks/solana/tokens/multi/{addresses}` | Names, symbols, and whether a token is listed on CoinGecko's main site (the "long tail" tag). |

The wallet endpoints need the Analyst plan or above.

## How Solana is used

- Connect Phantom (or any Wallet Standard wallet) to check your own wallet.
- Each losing bag has a Sell button. Harvest asks Jupiter's Swap API (`/swap/v2/order`) for a route into SOL and
  shows what Jupiter pays next to what CoinGecko says the bag is worth, with price impact and a warning when the
  route pays more than 3% under CoinGecko's price.
- You review and sign the transaction in your wallet. Harvest never holds keys; it passes your signed transaction
  to Jupiter's `/swap/v2/execute`, then refreshes your numbers.

## How gains are worked out

- Each swap is a sale of the token given up and a purchase of the token received, both at the swap's USD value.
- Dollar stablecoins (USDC, USDT, USD1, USDG, PYUSD and others, matched by CoinGecko coin id) count as dollars.
- Cost basis is first-in, first-out per token.
- A sale of tokens with no purchase in the loaded history (received by transfer, or bought before the history
  start) is flagged. Its gain is left out until a cost is known. Trades load from July 1 of the previous year by
  default, so late-2025 buys have a cost; set `HISTORY_START` to change that.
- Trades CoinGecko flags as anomalous are left out.

Data by [CoinGecko API](https://www.coingecko.com/en/api).
