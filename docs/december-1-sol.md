# Did SOL gain 2.8% on 1 December?

A reporter has two different stories available in the same day's trades. SOL traded briefly at a price nearly 2.8% above its opening price in one Orca pool. By the end of the UTC day, SOL had closed roughly 0.1% below the open in both pools checked.

| SOL/USDC pool | Hour containing highest trade (UTC) | Opening price | Highest price | Closing price | Open to high | Open to close |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| [Orca](https://www.geckoterminal.com/solana/pools/Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE) | 12:00–12:59 | $72.6176 | $74.6269 | $72.5422 | +2.77% | −0.10% |
| [Raydium](https://www.geckoterminal.com/solana/pools/3ucNos4NbumPLZNWztqGHNFFgkHeRMBQAVemeeomsUxv) | 13:00–13:59 | $72.6176 | $74.2061 | $72.5439 | +2.19% | −0.10% |

[On-chain data provided by GeckoTerminal](https://www.geckoterminal.com/). Prices are USD per wrapped SOL. The written claim is an example composed for this demonstration.

## Reproduce the comparison

The [Orca response](https://api.geckoterminal.com/api/v2/networks/solana/pools/Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE/ohlcv/hour?before_timestamp=1796169599&limit=24&currency=usd&token=base) and the [Raydium response](https://api.geckoterminal.com/api/v2/networks/solana/pools/3ucNos4NbumPLZNWztqGHNFFgkHeRMBQAVemeeomsUxv/ohlcv/hour?before_timestamp=1796169599&limit=24&currency=usd&token=base) contain hourly prices with fields for time, open, high, low, close and volume. Both pools trade wrapped SOL (mint `So11111111111111111111111111111111111111112`) against USDC on Solana.

1. Use the UTC day beginning 1 December 2026 at 00:00 and ending immediately before 2 December at 00:00. Sort the rows within that window by timestamp. Each pool supplied 24 consecutive hourly rows.
2. Divide the highest high by the opening price of the first hour, subtract one and multiply by 100. Each pool uses its own opening price.
3. Repeat with the closing price of the final hour in place of the high. Round only when displaying the results.

These data establish the prices observed in those two pools. The hour describes the candle's interval. It does not identify the precise time or size of a trade. The calculations do not estimate the price achievable for an arbitrary order.

[CoinGecko pool candle documentation](https://docs.coingecko.com/reference/pool-ohlcv-contract-address)

## A real long-tail counterexample on the same day

A separate lookup on 2 December asked whether the token with mint `DLp9NAmY1UHsxhPMRNxr8ntZNBCdg3njRAATrgxtH4Vy` gained 10.0% during 1 December UTC. The percentage is an illustrative claim. The [jimmy / SOL Raydium pool](https://www.geckoterminal.com/solana/pools/BJbkkbFao2ePCptuoMoRCeqJhLbFxXNF1QsGBQi3eh37) was the single eligible pool discovered. It opened at 15:51 UTC. The [hourly response](https://api.geckoterminal.com/api/v2/networks/solana/pools/BJbkkbFao2ePCptuoMoRCeqJhLbFxXNF1QsGBQi3eh37/ohlcv/hour?aggregate=1&before_timestamp=1796169599&limit=24&currency=usd&token=DLp9NAmY1UHsxhPMRNxr8ntZNBCdg3njRAATrgxtH4Vy&include_empty_intervals=false) contained four positive-volume intervals that day, starting at 15:00, 16:00, 18:00 and 20:00. Without the opening and closing hours the valid result was **Insufficient evidence**. Pool discovery uses today's index, so the set of discoverable pools can change. [On-chain data provided by GeckoTerminal](https://www.geckoterminal.com/).
