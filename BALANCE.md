# Valoria campaign balance · 26 December 2026

**Keep the current rules for the next playtest.** The biggest concern is the profitability of royal contracts in long games. The Crown specialist won 7 of its 8 baseline appearances over 30 days, including 4 of 5 against a mixed merchant who could also bid. All 152 awarded contracts across the 36 baseline games were delivered. Neither bidding policy defaulted under these conditions.

A useful next test is to let every merchant compete for profitable contracts. Record bids per tender, profit after sourcing and fees, and the proportion delivered. Compare one bidder against multiple bidders before changing the award budget or fine. Each strategy has only eight observations per duration in this run.

## Baseline

Everyone began with £2,000. Cells show mean final wealth rounded to the nearest pound and wins in eight appearances. Each duration includes 12 matches.

| Strategy | 10 days | 15 days | 30 days |
| --- | ---: | ---: | ---: |
| Business | £2,181 · 3 | £2,376 · 2 | £2,470 · 1 |
| News | £1,955 · 1 | £1,936 · 0 | £1,931 · 0 |
| Crown | £2,237 · 4 | £2,357 · 4 | £3,216 · 7 |
| Mixed | £2,186 · 4 | £2,395 · 6 | £2,875 · 4 |

The business specialist finished above starting cash in all 24 appearances. Its 30-day scores stayed between £2,435 and £2,495. The mixed strategy was competitive at every length and won half the 15-day games. The news trader finished below £2,000 in 15 of 24 appearances.

## Trading limits

The comparison run changed only the News strategy’s discretionary price limits. It used the displayed quote for both buys and sales. The baseline allowed buys up to 110% of the quote and sales down to 85%, rounded to £5. The two runs used the same seat lists and starting seeds.

| Match | Wide mean | Tight mean | Improved | Mean change |
| --- | ---: | ---: | ---: | ---: |
| 10 days | £1,955 | £2,028 | 7 of 8 | +£73 |
| 15 days | £1,936 | £2,066 | 7 of 8 | +£130 |
| 30 days | £1,931 | £2,156 | 6 of 8 | +£226 |

Tighter limits improved 20 of 24 scores. The trader filled 41% of requested units, down from 79%, and still won only once in each run. Teach the trade-off between getting a fill and accepting a worse price before strengthening news signals. Mean changes use unrounded scores. Two seed pairs produced different auction counts as play diverged, so the differences are estimates.

Both schedules completed, covering 72 games, 1,320 trading days and 3,520 player turns. Each schedule produced 75 surprise events, 133 auctions and 225 tenders. The same set of starting seeds was used twice, giving 36 distinct starting scenarios.

## What the bots did

- **Business** bought the affordable business with the largest positive estimated gain at base income, including maintenance and resale.
- **News** bought on a credible positive signal or two positive rumours and sold on a negative combined signal or on the final day. It avoided the current tender commodity and could bid on discounted auction lots.
- **Crown** quoted the full budget when payment covered at least 110% of the displayed cost of the goods and enough cash was available. It tried to source stock immediately, even before winning, and retried outstanding purchases.
- **Mixed** combined the policies, quoted about 90% of the Crown budget and retained a £450 cushion when purchasing businesses.

News and Mixed each had one chance per auction to bid up to 90% of the quoted lot value. Everyone left the hunt so no prize affected economic comparisons. These policies skip investigations and paid rumours. Human risk tolerance, auction bidding wars and puzzle skill could change the results.

## Repeating the test

From the repository root, install the test dependencies and run both modes on Node 22.6 or later.

```bash
npm install --prefix tests/market
node --experimental-strip-types tests/market/campaigns.mjs wide
node --experimental-strip-types tests/market/campaigns.mjs tight
```

An optional integer after the mode repeats the schedule with additional seeds. Each round covers all six pairs, all four triples and two four-player matches for each duration. Tied winners split one win. The log records each seed, score, trade volume, event count, tenders and auctions. A fresh server draw breaks exact fill ties, so reruns can vary.

The test applies the repository migrations to an isolated in-memory PostgreSQL database and rolls back each match. The bots use guest permissions and the normal game functions. Both runs checked that the final balances reconciled with player receipts. The comparison run also independently reconstructed inventory, fees and liquidation values, reading the private benchmark only after the game ended.
