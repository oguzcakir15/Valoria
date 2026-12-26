# Valoria campaign balance · 26 December 2026

**Keep the current rules for the next playtest.** Competition reduced the advantage of royal contracts in long games, but the specialist still won most games with discounted bids. In the first study, the Crown specialist won 7 of its 8 baseline appearances over 30 days, including 4 of 5 against a mixed merchant who could also bid. All 152 awarded contracts across the 36 baseline games were delivered. Neither bidding policy defaulted under these conditions.

The [royal contract comparison](#royal-contract-comparison) tests the effect of competing bids in longer games.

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

## Royal contract comparison

**Competing bids cut contract profits, but the specialist still won 8 of 12 games with discounted quotes.** The specialist finished with less wealth in every discounted game than in its paired solo game. These results support testing how merchants source goods before changing Crown budgets or penalties.

The second study used 36 new 30-day matches, 3,510 player turns and 147 distinct tender opportunities repeated in each condition. The conditions are separate simulations. Each row below covers the same 12 starting scenarios.

| Bidding policy | Bids per tender | Contested | Awarded | Delivered | Specialist wins | Mean specialist wealth |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Specialist only | 0.61 | 0 | 89 | 88 | 12/12 | £3,587 |
| Everyone at full budget | 2.05 | 97 | 135 | 134 | 6/12 | £2,900 |
| Everyone with rotating discounts | 2.06 | 98 | 134 | 133 | 8/12 | £2,768 |

| Bidding policy | Crown paid on deliveries | Total net profit | Mean net per award | Mean net on the 86 common awards |
| --- | ---: | ---: | ---: | ---: |
| Specialist only | £53,800 | £19,040 | £214 | £207 |
| Everyone at full budget | £80,270 | £26,173 | £194 | £188 |
| Everyone with rotating discounts | £67,460 | £16,434 | £123 | £120 |

More bidders picked up work the specialist had skipped. At full budget, total profit rose even though profit per award fell. Comparing just the 86 contracts awarded in all three versions, undercutting reduced average profit by 42% from the solo level. A specialist could earn less and still win because other merchants also earned less. The two-win difference between competitive policies is too small to establish which policy favours the specialist.

Only 3 of 358 awards defaulted, all on short wheat deliveries and two on the same underlying tender. A higher fine would have affected very few awards here. Next, compare buying before the sealed result with waiting for an award. Track the cost of unsold inventory from losing bids and how often late sourcing fails. That will help separate risk from bidding and risk from delivery.

### How to interpret the comparison

Each of the 12 starting scenarios was played three times, with three two-player rooms, three three-player rooms and six four-player rooms per condition. All included the Crown specialist. The first condition restricted bidding to that merchant. The second let every merchant quote the full budget, so equal offers went to a random bidder. In the third, target quotes rotated between 85%, 90%, 95% and 100% of budget by seat, scenario and day. Merchants raised low quotes to cover at least 110% of the displayed cost, in £5 steps. They skipped unaffordable tenders and could hold only one active contract. Everyone tried to buy missing stock before the award and tried again while responsible for delivery.

The test matched the tender dates, commodities, quantities, deadlines and budgets across conditions. It reset the random stream at the start of each trading day and before news publication inside a disposable database. This keeps extra tie draws from changing the next tender. Fill ties, player decisions, trading prices and business income can still vary. No test hooks run in the live game.

Net profit on a delivery is the payment less the weighted average cost of delivered stock, including buy fees and previous auction purchases. A default costs the deposit and full fine, including any amount owed. Inventory acquired for losing bids affects final wealth separately. A contested tender received at least two bids. All figures describe these bots, with twelve games per condition. Human bids may differ.

## Repeating the test

From the repository root, install the test dependencies and run the following checks on Node 22.6 or later.

```bash
npm install --prefix tests/market
node --experimental-strip-types tests/market/campaigns.mjs wide
node --experimental-strip-types tests/market/campaigns.mjs tight
node --experimental-strip-types tests/market/competition-test.mjs
node --experimental-strip-types tests/market/campaigns.mjs competition
```

An optional integer after the mode repeats the schedule with additional seeds. For wide and tight limits, each round covers all six pairs, all four triples and two four-player matches for each duration. The competition mode runs only the 30-day comparison. The first round uses seeds 42000–42011. Tied winners split one win. The log records each seed, score, trade volume, event count, tenders and auctions. A fresh server draw breaks exact fill ties, so reruns can vary.

The test applies the repository migrations to an isolated in-memory PostgreSQL database and rolls back each match. The bots use guest permissions and the normal game functions. All runs reconciled final balances with player receipts. The tighter limits and royal contract runs also checked inventory, fees and liquidation values, reading the private benchmark only after the game ended.
