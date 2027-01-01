# Valoria campaign balance · 1 January 2027

## Seat order, royal bids and pacing

**Keep payouts and scoring unchanged.** In 576 simulated matches the effect of more royal bidding depended on campaign length. The interface now flags opportunities at the castle and shows what winning would cost an independent merchant. Players still choose whether to bid.

Each pair below uses the same underlying market. In the first game the Crown specialist bids at the budget and the mixed merchant targets 90%. In the second game the business specialist and the news trader also consider an example bid just below 90%. They bid only when the higher supply cost still leaves more than their current estimated Guild bonus. All bidders try to source missing goods before the award. This tests a change in player decisions. The simulation cannot measure how often people notice or follow the new comparison.

| Campaign | Pairs | Mean winning gap | Wins from behind at halfway | Gaps of £500 or more | Loss-making awards |
| --- | ---: | ---: | ---: | ---: | ---: |
| 10 days | 96 | £217 → £160 | 37 → 49 | 6 → 6 | 0 → 3 |
| 15 days | 96 | £303 → £304 | 35 → 26 | 19 → 15 | 2 → 3 |
| 30 days | 96 | £443 → £340 | 23 → 39 | 34 → 23 | 1 → 16 |
| Overall | 288 | £321 → £268 | 95 → 114 | 59 → 44 | 3 → 22 |

The first-to-second gap is zero for joint winners. A comeback requires every eventual winner to be behind the leader after 5, 7 or 15 closes. An award loses money if the payment falls short of the cost of delivered goods including fees, or the winner defaults. Losses rose from 3 of 1,159 awards to 22 of 1,490. Both groups had three defaults. Losing a sealed bid can also leave a merchant holding unwanted stock. That risk affects final scores but is outside the loss count.

| Players | Pairs | Mean winning gap | Wins by seat with original choices | Wins by seat with more bidders |
| --- | ---: | ---: | --- | --- |
| 2 | 108 | £410 → £364 | 52.5 / 55.5 | 54 / 54 |
| 3 | 108 | £316 → £232 | 38 / 35.5 / 34.5 | 37 / 31 / 40 |
| 4 | 72 | £195 → £178 | 18 / 18 / 18 / 18 | 17.5 / 17 / 19.5 / 18 |

The host is first. Joint winners split a win. No seat led consistently. Each strategy appeared 207 times per group. The Crown specialist won 112 times under the original choices and 54.5 with more bidders. The news trader went from 23 to 86, the business specialist from 53 to 98.5 and the mixed merchant from 100 to 49. A fixed full-price bidder is vulnerable to undercutting. Human opponents can change their bids.

The schedule covered 108 distinct starting scenarios with each strategy rotating through every seat, including host and last to lock. The auction order stays with the strategy. Each match runs in a rolled-back PostgreSQL transaction with separate join timestamps. The test verifies player order, news trends, shocks, supply, fairs, auction goods and quantities, tender terms and final benchmark. Business income draws and partial-fill ties can differ. Bots leave the hunt together and skip spying and rumours. Rotations share conditions and should not be counted as independent samples.

The tighter trading limits accounted for most of the difference (£351 → £272 over 192 pairs). In a separate set of 96 pairs with wider news-trader limits the gap barely changed (£262 → £260). In the next human playtest, prioritise 15-day games. Track the time to finish each day, who notices open bids, whether losing bidders can sell unwanted goods, and whether anyone catches the leader after the seventh close.

### Reproduce the comparison

Run from the project root after installing the market test dependencies. The report checks for complete rotations and groups the results by length, player count and trading limits.

```bash
(
  set -e
  for days in 10 15 30; do
    node --experimental-strip-types tests/market/campaigns.mjs seats 2 "$days" tight bids
    node --experimental-strip-types tests/market/campaigns.mjs seats 1 "$days" wide bids
  done
) | node tests/market/seat-report.mjs
```

## Comebacks and competitive quotes

The deployed change adds a private bid comparison and Guild estimate. It preserves contract sizes, entry rules, fees and scoring for all ranks. Two exploratory schedules limited early quantities. Each produced 33 halfway comebacks in 108 simulations, the same count as the original rules. One capped the first half at four units. The other limited jobs to three units in the first half and five through two thirds of the game.

In a separate validation run, we played each of 108 new games to its midpoint, saved that state, and finished twice. In the second finish, merchants currently behind tried the discounted example whenever it qualified. Other decisions followed the existing strategies, including buying stock before the award. The comparison is available to all human players. Nobody is enrolled automatically.

| Match type | Pairs | Wins from behind at halfway | Wins from behind after two thirds | Average winning gap | Gap of £500 or more |
| --- | ---: | ---: | ---: | ---: | ---: |
| 10 days | 24 | 7 → 8 | 6 → 8 | £213 → £190 | 1 → 1 |
| 15 days | 24 | 9 → 13 | 4 → 7 | £229 → £172 | 4 → 0 |
| 30 days | 36 | 9 → 10 | 11 → 13 | £444 → £275 | 12 → 6 |
| 30 days, all strategies bid | 24 | 11 → 9 | 9 → 9 | £287 → £332 | 5 → 7 |
| All | 108 | 36 → 40 | 30 → 37 | £310 → £246 | 22 → 14 |

A comeback requires every eventual winner to be strictly behind the highest estimated wealth at the checkpoint. Checkpoints are taken after the first 5, 7 or 15 closes and the first 6, 10 or 20 closes. Tied winners have a zero final gap. The test checks that the midpoint positions, underlying trends, shocks, benchmark, fair routes, auction counts and tender terms match. It runs in isolated PostgreSQL. Allocation ties can vary between runs.

Ten pairs gained a halfway comeback and six lost one. Loss-making awards rose from 15 of 634 to 19 of 674. Defaults went from one to zero. The group with frequent bidding had wider margins, so a blanket discount can be a poor choice when rivals already bid aggressively. Private Guild estimates help players consider the cost of switching strategies. The simulation did not model players reading those estimates. Human playtesting is still needed.

Run the four `recovery` commands in README. Each output line shows a matched pair. Positive `behind` and `late` values indicate a comeback at the respective checkpoint. The `gap` field measures the final first-to-second margin in pounds.

## Closing margins in 30-day games

New long campaigns use 1.52 and 1.60 times benchmark cost for medium and large Crown jobs. Small jobs keep 1.42. All tiers retain the £10 addition and £5 rounding. Existing games and shorter campaigns keep the original schedule. This targets repeated large rewards without changing established orders or making budgets depend on rank.

The final comparison replayed 108 scenarios under both schedules in isolated PostgreSQL, for 216 completed games. Standard tight and wide trading limits reuse the same 36 seeds. The all-bidding group has 36 different seeds and rotates discounts. The test checks that paired games share the same trends, shocks, final benchmark, invitations, quantities and deadlines. It counts the gap between the two highest scores, with a tie counting as zero. The £500 threshold is a diagnostic equal to a quarter of opening cash.

| 36 games per row | Mean gap entering day 21 | Mean final gap | Final gap ≥ £500 | Losing awards | Defaults |
| --- | ---: | ---: | ---: | ---: | ---: |
| Tight | £488 → £435 | £642 → £565 | 23 → 20 | 3 → 5 | 0 → 0 |
| Wide | £430 → £387 | £620 → £555 | 22 → 19 | 3 → 3 | 0 → 0 |
| All bidding | £229 → £210 | £281 → £230 | 5 → 5 | 16 → 21 | 3 → 2 |

Average winning margins fell about 12.5% across this schedule. The share of awards that lost money rose from 22/916 to 29/914. The new thin margin warning shows the risk of a one-tick price rise on missing supplies. The bots did not use it. Mixed and Crown strategies still win most standard games. A smaller margin does not establish that comebacks are more common. Test real bidding and late lead changes with people next.

Run the three `race` commands in README. The gaps array samples public standings at the start of days 11, 16, 21, 26 and 30, then settled scores including liquidation and Guild awards. The earlier `economy` experiment compares two historical schedules. Partial fills can vary across runs.

## Merchant Guild scoring trial

In 144 simulated campaigns, the trading specialist won 19 of 96 appearances with the Guild and 6 without it. Each row covers 24 games with 16 appearances per strategy. The control subtracts the final bonus from each score and ranks the same players again. The policies did not adapt to the new incentive. The two limit settings share seeds. These are repeated scenarios, and human play may differ.

| Limit | Days | Trading wins before → after | Mean trading score before → after |
| --- | ---: | ---: | ---: |
| Tight | 10 | 1 → 6 | £2,078 → £2,148 |
| Tight | 15 | 0 → 4 | £2,113 → £2,217 |
| Tight | 30 | 1 → 3 | £2,146 → £2,335 |
| Wide | 10 | 1 → 2 | £1,988 → £2,032 |
| Wide | 15 | 3 → 3 | £2,073 → £2,164 |
| Wide | 30 | 0 → 1 | £1,902 → £1,989 |

Only 48 of the 96 trading appearances earned a bonus. Business, Crown and mixed policies received zero in all 288 appearances. Contracts and mixed play still led in long campaigns. Check whether human players deliberately pass up a business or bid to stay eligible and whether the cap is enough in 30-day games.

Run `node --experimental-strip-types tests/market/campaigns.mjs tight 2` and repeat with `wide 2`. Each seat reports its bonus separately. Ties split the win. Partial fills can vary between runs.

## Earlier strategy balance after dynamic supply

**Keep the current budgets for now.** A ceiling on high-value royal commissions reduced the specialist’s lead in average wealth. Mixed merchants won more games, and the trading specialist won no extra games. Trading remains the weakest standalone strategy in these tests. We added fee-aware comparisons of trading limits and affordable quotes so players can see their options before committing.

The final check covered 168 paired scenarios (336 completed games). The standard schedule used 24 starting scenarios for each duration and repeated each with tight and wide trading limits. Another 24 long games per rule set let all merchants compete for contracts. These are repeated simulations with 96 distinct starting scenarios. The candidate capped the premium above benchmark cost at the larger of £300 or 40% of cost, only on 30-day games. It changed 68 of 293 invitations on the standard long schedule and 70 of 253 on the competitive one. No caps changed in the shorter controls.

| 30-day setting | Business wins | News wins | Crown wins | Mixed wins |
| --- | ---: | ---: | ---: | ---: |
| Tight limits, current | 3 | 0 | 8 | 13 |
| Tight limits, ceiling | 3 | 0 | 7 | 14 |
| Wide limits, current | 3 | 1 | 9 | 11 |
| Wide limits, ceiling | 3 | 1 | 5 | 15 |
| All bidding, current | 6 | 2 | 8 | 8 |
| All bidding, ceiling | 8 | 2 | 4 | 10 |

Each row covers 24 games. Each strategy appeared 16 times per standard row. In the all-bidding comparison the Crown specialist appeared 24 times, the other three 18 times each. Compare each rule set against its own control. Under competitive bidding, loss-making awards rose from 6 of 230 to 9 of 229. There were no defaults in either group.

With current rules, the trading specialist’s mean final wealth at tight versus wide limits was £2,008 vs £1,913 over 10 days, £2,050 vs £1,932 over 15, and £2,095 vs £2,077 over 30. Tighter limits can miss trades. Whether showing the cost difference helps people make better decisions needs playtesting.

The test checks each pair for matching private trends, surprise events, final benchmarks, auction counts and tender dates, goods, quantities and deadlines. Random fill ties remain independent. The test SQL lives outside the migration directory and runs only in disposable PostgreSQL. For each duration, repeat the first command with both limit settings. The final argument on the second command enables competitive bidding.

```bash
node --experimental-strip-types tests/market/campaigns.mjs economy 2 10 tight
node --experimental-strip-types tests/market/campaigns.mjs economy 2 30 tight contest
```

## Dynamic supply check

The first comparison used the same 36 starting seeds and wide limits before and after the supply migration. Each group covered 660 trading days across 10-, 15- and 30-day games with two to four merchants.

| Measure | Fixed supply | Dynamic supply |
| --- | ---: | ---: |
| Player units filled / requested | 4,830 / 6,100 | 4,584 / 5,861 |
| Unit fill rate | 79.2% | 78.2% |
| Delivered / awarded contracts | 152 / 152 | 150 / 150 |
| Auctions | 133 | 133 |
| Surprise events | 75 | 75 |

A controlled 50-unit wheat buy filled 19, 26 and 34 units at supply indices of 70, 100 and 130 with identical independent valuations. The campaign runs allow order sizes and decisions to change. Tie draws can also vary between runs. These figures check playability and do not establish competitive balance.

A separate verification run with 36 wide and 36 tight campaigns reconstructed all six indices after each settlement. It checked the published bands, cash, stock, fills and final scores. All 301 awarded contracts were delivered. Test with people before tuning supply further, especially for short delivery windows.

## Earlier studies with fixed supply

**Keep the current contract rules for the next playtest.** Competition reduced the advantage of royal contracts in long games, but the specialist still won most games with discounted bids. In the first study, the Crown specialist won 7 of its 8 baseline appearances over 30 days, including 4 of 5 against a mixed merchant who could also bid. All 152 awarded contracts across the 36 baseline games were delivered. Neither bidding policy defaulted under these conditions.

See [when to buy supplies](#when-to-buy-supplies) for the latest timing and payout tests and the [royal contract comparison](#royal-contract-comparison) for the earlier bidding tests.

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

Only 3 of 358 awards defaulted, all on short wheat deliveries and two on the same underlying tender. A higher fine would have affected very few awards here. The [sourcing study](#when-to-buy-supplies) below separates bidding risk from delivery risk.

### How to interpret the comparison

Each of the 12 starting scenarios was played three times, with three two-player rooms, three three-player rooms and six four-player rooms per condition. All included the Crown specialist. The first condition restricted bidding to that merchant. The second let every merchant quote the full budget, so equal offers went to a random bidder. In the third, target quotes rotated between 85%, 90%, 95% and 100% of budget by seat, scenario and day. Merchants raised low quotes to cover at least 110% of the displayed cost, in £5 steps. They skipped unaffordable tenders and could hold only one active contract. Everyone tried to buy missing stock before the award and tried again while responsible for delivery.

The test matched the tender dates, commodities, quantities, deadlines and budgets across conditions. It reset the random stream at the start of each trading day and before news publication inside a disposable database. This keeps extra tie draws from changing the next tender. Fill ties, player decisions, trading prices and business income can still vary. No test hooks run in the live game.

Net profit on a delivery is the payment less the weighted average cost of delivered stock, including buy fees and previous auction purchases. A default costs the deposit and full fine, including any amount owed. Inventory acquired for losing bids affects final wealth separately. A contested tender received at least two bids. All figures describe these bots, with twelve games per condition. Human bids may differ.

## When to buy supplies

**Keep the current Crown budget and default fine.** A 10% budget cut shifted wins to business owners. They won 39 of 72 appearances with the cut, up from 27. The share of awards that lost money rose from 8.2% to 14.2%, while the default rate changed by less than half a percentage point. The specialist retained an advantage with the current rules, so check this again with human players before making a smaller adjustment.

The sourcing study ran 276 simulated 30-day matches across 48 starting scenarios and 26,910 player turns. Each scenario had two to four players using the competitive quotes above. The first 48 games in the completed rerun tested four buying policies. Exact fill ties use a fresh random draw, so award counts can differ slightly between runs. With everyone buying early, merchants missed 1 of 137 deliveries (0.7%). When everyone waited for an award, they missed 17 of 139 (12.2%).

### Buying before versus after an award

The following results use 24 fresh scenarios at the current budget, repeated once per policy. Merchants either bought missing stock on bid day or started buying the next morning if they won. Both approaches could retry until the deadline. Waiting merchants left the same cash and order slot unused on bid day to keep their other plans comparable.

| Buying policy | Missed deliveries | Stock bought for losing bids | Cost still held at close | Recovered at close | Net per award |
| --- | ---: | ---: | ---: | ---: | ---: |
| Everyone buys early | 0 / 256 (0.0%) | £65,800 | £23,271 | £21,122 | £125 |
| Only the specialist waits | 6 / 259 (2.3%) | £41,070 | £6,678 | £6,093 | £131 |
| Only the rivals wait | 28 / 259 (10.8%) | £20,050 | £13,084 | £13,950 | £114 |
| Everyone waits | 33 / 262 (12.6%) | £0 | £0 | £0 | £117 |

When rivals bought early, delaying just the specialist’s purchases increased its mean score from £2,589 to £2,665. With rivals already waiting, the same switch reduced it from £2,766 to £2,733. Neither switch changed the specialist’s win count. The best choice for a player depends partly on what other bidders do.

The stock columns cover purchases for bids that lost. Goods sold later or used in another delivery leave this pool at their proportional share of the cost, including fees. The two closing columns compare the cost of the remaining units with their share of the actual liquidation proceeds. Merchants can recover some or all of the original spend. Net per award includes defaults and excludes unsold inventory, which counts separately in final wealth.

### Testing a 10% reduction in the Crown budget

The same 24 scenarios and four buying policies ran again with each tender cap reduced by 10% and rounded to £5. The bids, deposits and payments followed normal game rules. Average profit per award fell by about 35%. Each row covers 96 matches. Wins are shown against the number of appearances for each strategy.

| Budget | Missed deliveries | Net per award | Crown wins | Business wins | Mixed wins | News wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Current | 67 / 1,036 (6.5%) | £121 | 42 / 96 | 27 / 72 | 11 / 72 | 16 / 72 |
| 90% | 63 / 1,026 (6.1%) | £78 | 34 / 96 | 39 / 72 | 12 / 72 | 11 / 72 |

### Testing the deadline rule

At the current budget, 65 of 67 defaults involved a one-day deadline. A final comparison used 12 further scenarios. In the selective policy, all merchants bought early for one-day deliveries and waited for the award on two- and three-day deliveries.

| Buying policy | Missed deliveries | Stock bought for losing bids | Cost still held at close | Recovered at close | Net per award |
| --- | ---: | ---: | ---: | ---: | ---: |
| Everyone buys early | 0 / 119 (0.0%) | £30,760 | £11,238 | £10,145 | £98 |
| Selective | 0 / 118 (0.0%) | £12,375 | £3,839 | £3,840 | £102 |
| Everyone waits | 11 / 119 (9.2%) | £0 | £0 | £0 | £103 |

Merchants who bought early only for one-day deadlines fulfilled all 118 contracts in this sample and reduced spending tied to losing bids by 60% compared with buying early on every bid. Waiting on everything caused 11 missed deliveries, all due the next day. A playtest should check whether players can identify this risk before committing. Early orders can still fail to fill.

The scenarios share the same tender opportunities and underlying market shocks within each comparison. Changes in orders can alter fills, who wins and which tenders receive bids. The total match count includes repeats of the same starting conditions. This evidence applies to the tested strategies and durations.

## Repeating the test

From the repository root, install the test dependencies and run the following checks on Node 22.6 or later.

```bash
npm install --prefix tests/market
node --experimental-strip-types tests/market/campaigns.mjs wide
node --experimental-strip-types tests/market/campaigns.mjs tight
node --experimental-strip-types tests/market/competition-test.mjs
node --experimental-strip-types tests/market/campaigns.mjs competition
node --experimental-strip-types tests/market/sourcing-test.mjs
node --experimental-strip-types tests/market/campaigns.mjs sourcing
node --experimental-strip-types tests/market/campaigns.mjs payouts 2
node --experimental-strip-types tests/market/campaigns.mjs deadlines
```

An optional integer after the mode repeats the schedule with additional seeds. For wide and tight limits, each round covers all six pairs, all four triples and two four-player matches for each duration. The 30-day studies use separate seed ranges. Competition starts at 42000, sourcing at 53000, payouts at 54000 and deadlines at 55000. Each round uses 12 seeds. Tied winners split one win. The log records each seed, score, trade volume, event count, tenders and auctions. A fresh server draw breaks exact fill ties, so reruns can vary.

The test applies the repository migrations to an isolated in-memory PostgreSQL database and rolls back each match. The bots use guest permissions and the normal game functions. All runs reconciled final balances with player receipts. The tighter limits and royal contract runs also checked inventory, fees and liquidation values, reading the private benchmark only after the game ended.
