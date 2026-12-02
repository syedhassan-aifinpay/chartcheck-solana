# ChartCheck

ChartCheck helps a reporter verify a Solana price headline before publishing. Enter a token's mint address, a percentage claim and a completed UTC date. The evidence report compares the peak or trough with the closing return in each sampled pool, identifies coverage gaps and links back to the data.

[Open ChartCheck](https://syedhassan-aifinpay.github.io/chartcheck-solana/) · [Watch the 65-second demo](https://syedhassan-aifinpay.github.io/chartcheck-solana/demo/) · [Reproduce the 1 December SOL case](docs/december-1-sol.md)

![ChartCheck claim desk with a saved SOL price claim](docs/screens/01-claim-desk.png)

## Run locally

Install Node.js 22.9 or newer and npm. From the repository root, run:

```sh
npm ci
npm run build
npm start
```

Open **http://127.0.0.1:4173**. The saved case runs offline after installation. New lookups require internet access. Try the three worked claims to compare an intraday high, a supported close and a move beyond the observed range. The fourth case makes a live request for a thinly traded token. When verified on 2 December, its single eligible pool had four of the 24 hourly candles and no measurable daily close. If the provider is unavailable, the checker can open the timestamped observations for this case. [Inspect the saved sparse-market evidence](https://syedhassan-aifinpay.github.io/chartcheck-solana/?mode=snapshot&mint=DLp9NAmY1UHsxhPMRNxr8ntZNBCdg3njRAATrgxtH4Vy&date=2026-12-01&claim=10.0). Choose **Fetch from CoinGecko** to run your own query.

To set a different port or use a CoinGecko API key, copy `.env.example` to `.env`, fill in the values you want and restart the server. The free public source works with both credential fields blank.

```sh
npm test
```

## How CoinGecko API is used

Pool discovery looks up Solana markets by mint and samples up to three pools that existed by the end of the selected day. It favors pairs with common reference assets and different venues. Historical USD candles for those pools supply the opening, high, low, closing and volume observations. ChartCheck aligns the dates in UTC and calculates each return from that pool's opening price. The cited Orca and Raydium observations are also preserved for a reproducible December 2026 example.

With a CoinGecko Analyst key, set `COINGECKO_PRO_API_KEY`; for a Demo key, set `COINGECKO_DEMO_API_KEY`. The server makes the upstream request. With both fields empty, it uses CoinGecko's public GeckoTerminal service.

[Pool discovery](https://docs.coingecko.com/reference/top-pools-contract-address) · [Pool candles](https://docs.coingecko.com/reference/pool-ohlcv-contract-address) · [GeckoTerminal](https://www.geckoterminal.com/)

## How Solana is used

Every live check starts from a Solana mint address and queries pools on the Solana network. A token may appear on either side of a pair; the mint determines which asset's USD prices enter the calculation. The links in a report identify the actual pools. Checking and sharing evidence requires no wallet connection or signature.

## Reading the report

The chart plots observed pool data for the chosen date and the table exposes the denominator, returns and coverage separately for each trading venue. Use **Copy citation** for text with the sources or **Save evidence card** for a PNG that travels with the figures.

![Price evidence for the checked claim](docs/screens/02-price-evidence.png)

![Comparison of sampled Solana pools](docs/screens/03-pool-comparison.png)

[Download a real evidence card](docs/screens/evidence-card.png)

## Scope of a verdict

Prices in the report describe observed trades in sampled pools. A high in one pool and the final close across two pools can support two different sentences about the same day. For a pool to count in a verdict, the opening and closing intervals must contain trades, at least 75% of the day's intervals must have valid observations, and conflicting duplicate candles must be absent. ChartCheck requires two comparable pools. It keeps the precision entered by the writer: a claim of 2.8% is tested at one decimal, while 2.80% is tested at two. The fixed sample is a research case, with the same terms and values for each reader. A fresh lookup depends on current API coverage and availability.

## Public browser edition

The judges’ link runs this same interface from GitHub Pages. It contacts the public GeckoTerminal API directly in the browser and uses no credentials. The default saved report is packaged into the site. If the upstream service rate-limits a live request, the interface displays the error and the last completed result. To reproduce the static package, run `npm run build:pages` after `npm ci`. The output lives in `docs/`.

## Project

Built in December 2026 for the Analytics, Data & Media track of the Superteam × CoinGecko Long Tail hackathon. The public repository contains the ChartCheck interface, calculation and data modules, and a standalone Node server.

The original source code is available under the [MIT License](LICENSE). Third-party data and marks remain subject to their providers' terms. [Powered by CoinGecko API](https://www.coingecko.com/en/api/)
