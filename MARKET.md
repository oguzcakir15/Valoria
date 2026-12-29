# Valoria · Merchant Exchange

Run `supabase/migrations/202612250001_market.sql` after Milestone 1, once in the Valoria project's SQL editor. It is transactional and can be reapplied. Do not rerun the original setup. Existing matches begin on trading day 1 with their members and messages intact. Apply `202612250002_ledger.sql`, `202612250003_businesses.sql`, `202612250004_news.sql`, `202612250005_gazette.sql`, `202612250006_intelligence.sql`, `202612250007_auctions.sql`, `202612250008_contracts.sql`, `202612260001_treasure_hunt.sql`, `202612260002_market_review.sql`, `202612260003_rematches.sql`, `202612260004_liquidity.sql`, `202612260005_supply.sql`, `202612260006_guild.sql`, `202612260007_commissions.sql`, `202612280001_whispers.sql` and `20261229130044_travelling_fairs.sql` once each, in that order. Existing merchants start with no businesses. Refresh cached tabs. The ledger migration preserves the latest known close and records every future close, including days without trades.

## Invitations

New lobbies draw from 0000–9999. Treat a code as text to preserve zeros. The legacy option accepts ten-character invitations. Codes apply to waiting lobbies only. Starting a match frees its number. The original browser resumes a match by room UUID and guest identity. Share codes privately. There are only 10,000 combinations and the per-guest throttle (eight join attempts and five creations per minute) cannot stop guesses from multiple identities. Add gateway rate limits or host approval before wider release.

## Reviewing a turn

- The Exchange compares each quote with the previous trading morning. The first day has no change. Average cost includes buy fees and auction purchases. The profit preview assumes a full sale at the chosen minimum and deducts the fee.
- Max buy accounts for fees, other orders, purchases, rumours and contract cover. Max sell protects stock owed to the Crown. Only orders added to the sheet are submitted.
- Estimated business gain compares purchasing now with skipping the purchase at base income and constant subsequent holdings. It includes the change in combined closing value and, in 30-day campaigns, the higher maintenance on all holdings. Actual earnings depend on the market.

## Comparing a trade with the news

Select a commodity in the Exchange to compare today’s merchant and supplier reports. Agreement counts only explicit arrows. Check each source’s label because two rumours can agree. Crop conditions, tavern stories and your own survey are separate. The News archive compares each arrow with the actual move from that morning to that close when both prices are known. A flat price is a separate outcome. Orders, rounding and surprise events can affect the close.

For a buy, the resale figure assumes the whole lot fills at your maximum and you later sell the same quantity in one order. It includes both rounded fees and treats the lot separately from existing inventory. For a sale, the break-even figure uses your weighted average cost including purchase fees and auction stock, plus the sale fee. Both figures use the first £5 price step that covers the cost. Partial fills can change the fee per unit. The final day has no later trading session, so new buys show a liquidation reminder instead. These estimates never set a limit or submit a trade.

When you move the limit away from the quote, the Exchange shows the extra cost of a higher buy limit or the proceeds forgone at a lower sell limit. Both assume full fills and compare rounded fees at each price. A stricter limit shows how far the price must move before the order qualifies. **Use quote** resets just the limit field.

## Reading market volume

The Exchange compares a limit against up to five recent closes. A buy qualifies at or below the maximum and a sale at or above the minimum. This count describes previous prices only. Your fills count units received or sold against units requested for the same good and side over those days. Add or update the order to save it.

History shows matched units per good at each close, counting each transaction once and including background merchants. Auctions and contract deliveries are separate. Older closes retain prices only and are excluded from volume averages and size warnings. No live orders or individual rival fills are shared. In History and Report, compare the closing price with your own limit to distinguish an ineligible order from a shortage of units.

## Merchant Guild

The first morning fixes eligibility rules for the whole game. Matches that started before the Guild update retain their original scoring. A fresh match offers the Guild bonus to anyone who buys no business and wins no royal contract. A last-day business purchase or a default counts. A losing bid leaves you eligible.

The Guild matches positive trading profit pound for pound at final settlement. Add the proceeds of filled Exchange sales and independent stock liquidation, then subtract filled purchases, all trading fees and winning auction bids. Treasure, intelligence and rumours are separate. The bonus cannot exceed either net Exchange sales after fees or £20 per scheduled day (£200, £300 or £600). Without a filled sale the bonus is zero.

For example, £180 of net sales and £50 in liquidation against £160 spent on purchases including fees earn £70. The bonus adds £70 to final wealth. Cash and earlier standings stay unchanged. The Exchange shows the current sales limit. Results and the final Report show the settled award privately. Abandoned matches award nothing.

Standings shows an optional, private estimate before settlement. It uses the same caps on sales and profit, values all stock at current market quotes and ignores open orders. The actual calculation uses independent liquidation prices. A draft business or a pending quote leaves the estimate visible until the purchase or award settles.

## Commodity supply

New campaigns track production separately for all six goods. In History, inspect a settled day or check Report for the full market. Tight means background merchants offered fewer units than usual at a given relative price. Ample means more. The number actually traded also depends on demand, competing orders and the closing price. A tight market can still see a price fall. The Exchange shows the most recent run of days in the same band. The current band is hidden until settlement. A survey is an estimate and can disagree with the outcome.

The morning edition sets a private index before any orders. Start at 100. Carry 45% of the previous deviation from 100 and subtract 120 times the current fractional trend. For the affected good only, subtract 12 after a positive price shock or add 12 after a negative one. Round to the nearest integer and clamp to 70–130. Wheat weather already contributes to its trend. No player order, rumour, displayed quote or additional random draw enters the index.

Scale only the background sellers’ offer curve by the index divided by 100, before rounding quantities. Buyer demand, player quantities, fees, price guards and the independent valuation benchmark retain their rules. A settled index at or below 90 is tight, 110 or above is ample, and the rest is normal. Only these labels are public to members. Matches with a first edition published before the migration retain fixed supply throughout, including partially submitted days. Rematches start fresh.

## Travelling fairs

The first edition of a new game stores a shuffled route privately. On Days 2, 7, 12, 17, 22 and 27, up to the game length, one good arrives and another leaves. Each good appears once in the first three fairs. During the next three it changes roles and travels with a different partner. Each fair is announced the previous morning and recorded in both editions. Returning to the same lobby keeps the route. Matches with an older first edition continue without fairs.

For one close only, the incoming good uses a seller index of 130 and the outgoing good uses 70. Only the two public supply labels and the date are announced. Ordinary production is computed as usual and saved privately for the next morning’s calculation. A fair leaves the independent valuation benchmark, day limits, demand and forecasts alone. Closing prices can still move in either direction and feed into later quotes. A spy’s supply estimate covers the ordinary trend before the fair.

The isolated `fairs` campaign test repeats each fair close with the same orders and closing shocks, first using ordinary production and then the caravan. It checks that only the two named goods can change price or volume and that the independent benchmarks match. Each comparison records how many of the two goods changed. Individual fills may differ when merchants tie for scarce units.

## Prototype rules

Each merchant begins with £2,000 and empty stock. Opening prices are Wheat £20, Wood £40, Iron £80, Silk £100, Spices £60 and Gems £150. Pick a good, enter units and a limit, then add the order. Up to four different goods may be traded each day, one order per good. Editing replaces the earlier order. Unsubmitted drafts stay in this browser. End Day submits privately. Review the sheet before confirming. Confirmation locks it for the day, including an empty sheet. An empty day is allowed. If someone leaves before submitting, the remaining players can wait for them or vote to abandon after the grace period.

The server reserves against starting stock and cash at the limit plus fees. Sales cannot fund ordinary purchases before settlement. Proceeds become available at the auction after the close. The last submission settles the whole book in one locked transaction. Eligible orders share finite volume proportionally with background merchants. Orders expire that day. Fees are 0.5% per filled order, rounded to the nearest £5. At the end, rank is based on cash, stock liquidation at an independent depth-adjusted benchmark plus business value and any Merchant Guild bonus, less outstanding maintenance and Crown fines. Equal high scores share first place.

## Businesses

Open **Businesses**, reserve a purchase and review it on **Exchange**. Switch or remove the reservation before confirming End Day. Businesses share cash with trades but have their own slot. A merchant may buy one per day and own three in total, including duplicates. Purchases settle after trades. Businesses stay with the owner until the end. There is no early sale.

| Business | 10 days | 15 days | 30 days | Base income per morning | Market |
| --- | ---: | ---: | ---: | ---: | --- |
| Farm | £370 | £400 | £560 | £10 | Wheat |
| Sawmill | £560 | £600 | £840 | £15 | Wood |
| Mine | £835 | £900 | £1,260 | £25 | Iron |
| Trading Post | £1,115 | £1,200 | £1,680 | £30 | All six equally |

Income starts the morning after purchase. Each type uses the latest independent benchmark change (capped at ±15% per good). Multiply base income by 1 plus 2.1 times that change plus a normal random adjustment with standard deviation 0.16. Round to £5 with a floor of zero. Copies of the same type owned by one merchant share the draw.

Only 30-day games charge maintenance. Every fifth morning after income, each business costs 1.5%, 2.25% or 3% of its original price at one, two or three businesses owned respectively, rounded per business to £5. Unpaid bills carry forward to the next morning and reduce final wealth. Combined business value is 85% of total purchase cost rounded to £5. A last-day purchase earns no income.

## Reports and availability

History plots each good from opening through the latest close. The private report separates the change in cash from the change in estimated wealth and realised profit. Cost basis is the weighted average purchase cost including fees. A sale realises its net proceeds minus the cost of units sold. The final wealth change includes the liquidation adjustment. Live standings include cash, stock at market quotes and business value less arrears, with equal values sharing rank. Rivals see totals and readiness only.

An open, visible game sends a heartbeat every 15 seconds. After 45 seconds without one the game shows that merchant as away. Backgrounding a phone or hiding a tab can count as being away. After every absent merchant has been away for ten minutes, the remaining players may vote. Everyone still present must agree, including the sole remaining player in a two-player game. A returning player or a day's settlement clears votes. Abandonment ends the match without settling the current day or declaring a winner. No bot takes over.

## News and events

Read The Valoria Herald under News before placing orders. Both sources see the same underlying conditions and make independent errors. Every player sees the same edition, including after a refresh. Merchant press weights are 8% verified opening quote, 27% credible, 45% rumour and 20% absent. Regional suppliers are 28% credible, 52% rumour and 20% absent. Arrows indicate a noisy signal beyond ±3.5%. The verified ledger shows the previous change when both quotes are available. Only opposite arrows trigger the conflict label. Archived editions compare the opening quote with the actual close. In History, select an event day to inspect its headline alongside the price chart. Report shows the headline with the day's trades. Returning to the lobby before the first trade preserves the opening edition. Existing editions keep their original reports and have no retroactive crop forecast.

Each good carries 65% of yesterday’s private trend. Add uniform noise within ±8 percentage points for five goods and ±6.4 for wheat. Wheat also gets 25% of current weather pressure. Cap the resulting trend at ±15%. Weather retains 70% of its previous value plus a normal adjustment (standard deviation 4.5 points), bounded at ±13%. The crop forecast adds independent noise (standard deviation 3.5 points). Pressures above 3.5 points indicate poor growing conditions and below −3.5 indicate favourable conditions. Only the qualitative forecast is shared.

Wheat opens at £20. Rounding each small movement immediately to £5 used to discard most of the signal. The server now carries the difference between the raw reference and the nearest tick to the next day, separately for wheat quotes and the independent benchmark used for farm income and liquidation. Both remainders are calculated before player orders clear.

Settlement adds independent ±8 points per good. On 11% of days one random good also gets a positive or negative 8–14 point shock. The quote and independent business and liquidation benchmark share these conditions. Orders, price guards and rounding can offset a shock. The server draws surprises only at settlement. A day already locked by any merchant at rollout retains the previous rules until the next morning.

## Investigations and misinformation

Open **News → Spy Report** for a private report or **News → Tavern** to plant a story. Choose a commodity in either view. These actions have separate cooldowns. Neither uses a trade slot. All prices below use game cash.

- Confirming an investigation spends £15 immediately. Only you see the estimate. A survey on Day 1 allows another on Day 5. The current day's survey survives refresh and a duplicate request cannot reroll the result. The estimated supply signal is 35% of the current hidden trend plus normal noise with a 5 percentage point standard deviation. Above +3.5 points means tight supply, below −3.5 means ample, otherwise uncertain. An investigation also has a 78% chance to flag a paid story from a rival about that good. It never identifies the author. A negative result proves nothing.
- A campaign reserves £15 for a shortage claim, separately from trade limits, fees and businesses. Switch or remove it before End Day. The press charges the fee only at settlement. All attempts start a five-day cooldown, so the next opportunity after Day 1 is Day 6. No campaigns in the final two days. You may choose any good regardless of stock.
- The press prints 66% of attempts anonymously the following morning, disputes 18%, and exposes 16%. Disputed and exposed stories do not print. Exposure also costs up to £25 of remaining cash after trades and reserved purchases, before morning income. Reputation falls to 65% of its previous level with a floor of 25%. Outcomes, fines and reputation stay private. Campaigns cancelled by abandonment cost nothing.
- The eight templates change the wording only. Ordinary tavern gossip can use any of the same templates from Day 2 onwards. Per good, the chance is 16% plus half its trend. Duplicate tips merge into one per good. Among published templates the strongest reputation wins, with ties going to the first processed. The shared edition includes the good, wording and reach only. Widespread circulation is drawn using the strongest source reputation times (55% plus twice the new trend), limited to 15–85%. Ordinary gossip uses full reputation. Both local and widespread stories are unverified. No orders, prices or business income are generated by claims.
- News archives and private daily reports show your actions and costs. Other players' estimated wealth excludes today's private survey charge until the market closes. Immediate survey spending can end the host's pre-trading reset window.

## Special auctions

Each trading close before the final day has a 20% chance of an English auction. A caravan lot (65%) or a supply consignment (35%) contains 3–8 units of a single good. Both go into regular inventory. There is no delivery obligation. The opening total is the greater of a random multiple of the closing quote (63%, 75%, 90%, 103%, 115% or 132%) and 80% of the independent benchmark, multiplied by quantity and rounded to £5.

- The server opens a 30-second clock after trades and campaign charges. Each bidder keeps £75, committed business costs and outstanding maintenance separate. Only the bidder sees their limit. The next morning's income is unavailable.
- Everyone can see the leading offer, recent bids and passes. Enter the whole-lot price. The first offer must reach the reserve. Raise in £5 steps. The server checks the exact submitted amount under the room lock. Equal or stale offers never trigger automatic raises. Leaders cannot withdraw or raise their own bids. A pass lasts for the rest of the lot.
- Each valid late offer leaves at least eight seconds on the server clock. The auction closes early if everyone except the leader passes, or goes unsold if everyone passes. The leader pays their last offer once. There is no trading fee on auction lots.
- If all clients disconnect, the deadline still applies. The first subsequent market read or auction action completes an expired sale before revealing the new day. The next morning's purchases, income and maintenance post once. The Exchange displays the result and Report retains it on the day the auction opened. Stock and cost basis include wins after that day's trades.

## Royal contracts

For an open tender, the Exchange previews estimated profit at the highest affordable quote until you save a bid. Under **Compare affordable quotes**, the top amount fits your available cash after the supply reserve and deposit. The low amount is the first permitted £5 step covering estimated cost. A middle option appears when there is space. If no affordable quote covers costs, only the highest affordable amount appears with a loss warning. Selecting a row edits the input only. You can still enter your own price.

**Compare a bid** uses the highest £5 step strictly below 90% of the Crown budget. The comparison values held units at today’s quote because they already count towards live wealth. It includes one buy fee for any missing units. The second line tests a 25% rise in the cost of missing stock, rounded to a £5 step with a minimum rise of £5. Both illustrations assume a winning bid, a full fill where necessary and successful delivery. They exclude any lost Guild bonus. The ordinary profit table below still uses the historical cost of owned goods.

The example requires a margin of at least 15% over today’s cost, at least £5 of gain at the higher price, and enough available cash for the deposit plus the larger of the supply reserve and the stressed purchase including fees. It stays hidden for an existing quote, an order in the same good, insufficient trading slots for a missing purchase or a locked day. A player with an active delivery sees that job instead. Other merchants’ bids and inventories are never inputs.

Enter a total quote and expand **Estimated cost** for the break-even quote and assumptions. The delivery estimate uses the average cost of stock remaining after planned sales. It uses the limit for a saved buy order, today's price for any remaining gap and the estimated fee for each purchase. It allocates the blended cost only to the units delivered. If the stock ledger is incomplete, the preview flags its use of today's price. A thin margin warning appears when a £5 increase per missing unit would erase the projected profit or turn a break-even bid into a loss. The check includes the extra purchase fee and assumes every saved order fills at its limit. The returned deposit adds no profit. Prices, partial fills and subsequent trades can change the outcome.

For a one-day deadline, consider buying on bid day. With two or three days, waiting for the award reduces the risk of owning unwanted goods. **Prepare buy order** opens the exchange with the total missing quantity filled in. Check the limit and select **Add buy order** or **Update buy order** to save it. A matching sale must be reviewed separately. Only a saved quote goes into End Day. An unsubmitted price edit stays in this tab during the day and is lost on reload. A losing bid leaves your trades in place.

Each new morning with at least three more trading days has a 42% chance of a tender. The draw is tied to the edition, so rejoining, refreshing and reopening a lobby cannot change it. Existing matches keep their current edition. The Crown uses the independent benchmark, ignoring any price changes caused by players. Its maximum total payment is the quantity times that benchmark times the tier multiplier, plus £10, rounded to £5.

| Tier | Chance | Quantity | Delivery after award | 10 or 15 days | 30 days |
| --- | ---: | ---: | ---: | ---: | ---: |
| Small | 40% | 2–4 | 1 day | 1.42 | 1.42 |
| Medium | 40% | 4–6 | 2 days | 1.58 | 1.52 |
| Large | 20% | 6–9 | 3 days | 1.80 | 1.60 |

The first edition fixes the schedule. Games already underway before the revised commission schedule use the 10 or 15 day column for all durations. For example, a new 30-day campaign offers up to £1,290 for a large consignment worth £800 at the benchmark. A shorter campaign offers £1,450 for the same lot. Rank has no effect on the budget.

- Enter a total price in £5 steps from half the Crown budget (rounded up to the next valid tick) through the full budget in **Contracts**. A £105 budget permits £55–£105. This keeps the deposit positive even for the smallest lots. The rule applies on submission and preserves previously sealed bids. Review, edit or remove it before confirming **End Day**. Quotes use a separate slot. When everyone locks, the lowest valid quote wins, with a random draw for ties. Only the winner and winning amount become public. Only one active contract per merchant.
- The winner pays a 20% deposit. Before locking, cover missing units at 120% of the current unit quote rounded to £5. Planned sales reduce available units. Matching buy commitments count towards cover. This reserve limits the initial commitment and subsequent auction bids. The game leaves sourcing decisions to the player.
- Held deposits count towards estimated wealth. Units set aside for delivery cannot be sold. After the last regular trade on the due day, the Crown takes the full quantity and returns the deposit with the payment. A matching lot won at that evening’s auction arrives too late. Delivery precedes final liquidation.
- A short delivery consumes no stock. The Crown keeps the deposit and charges 8% of the agreed price. Deposit and fine round separately to £5. Fines cannot consume funds already committed to business purchases and rumour fees. Any shortfall comes from available morning cash after income, before maintenance. Remaining debt reduces the score, including on the last day.
- **Report** records the award, delivery, deposit, default and subsequent collections. Realised profit uses the average cost of delivered units including fees and auction purchases. A default records the loss of the deposit and the full fine once.

## Treasure Hunt

| Match length | Hunt after day | Total cash prize |
| --- | ---: | ---: |
| 10 days | 5 | £60 |
| 15 days | 8 | £60 |
| 30 days | 15 | £120 |

The Exchange shows a reminder on the hunt day. Finish any auction first. The room has three minutes to play, with no speed bonus. Regular settlement and business income post once. The next day remains hidden until everyone finishes, leaves or times out. The first market read or action after expiry settles an unattended room.

1. Each merchant plays the same three puzzles independently. Each has three attempts. Incorrect answers are recorded privately. Missing all three on a single puzzle makes the remaining hunt practice only.
2. Clues identify a riverbank, a side of the king’s road and a sun or moon seal. Choose one of eight map locations, then confirm. You can search up to three distinct sites. Reloading restores your progress and preserves the deadline.
3. Among eligible finders, the fewest puzzle mistakes wins. Wrong searches break ties. Exact ties split the cash equally. With no eligible finders, nobody gets paid. Others see the winners and treasure location at the end, never your answer history.
4. The result appears on the next morning’s Exchange and in the hunt day’s Report. Winnings count as cash and wealth, outside trading profit. The hunt itself changes no inventory, prices, contracts or business yields.

### Provisional prize calibration

In 90 simulated markets per duration using the v33 simulator, I checked how often giving one randomly chosen merchant the entire prize would move them from below the highest score to outright first. I tested every possible recipient, then averaged the proportions across matches. This holds trading fixed and does not model reinvestment, ties in the hunt or human skill.

| Duration | £60 | £120 | £180 |
| --- | ---: | ---: | ---: |
| 10 days | 27.0% | 43.7% | 49.4% |
| 15 days | 26.7% | 43.6% | 49.4% |
| 30 days | 16.8% | 31.9% | 38.1% |

For each duration, use v33 defaults with trial index i from 0 through 89, seed 65000+i, 2+i%3 adaptive expert seats, and style (floor(i/3)+seat)%6 using zero-based seats. The smaller pots limit how often the bonus alone changes the winner and split evenly between two, three or four merchants in £5 units. Revisit after multiplayer playtests.

## Design and scope

Based on the v33 simulation. This prototype uses persistent trends and variable background supply. The supply response and recovery rates are provisional. Price steps, volume/imbalance scoring, daily price guards, proportional fills and independent liquidation follow the simulator design. Ties use a fresh server seed. The 1,000-unit and £100,000 limit bounds protect arithmetic. See the [campaign comparison](BALANCE.md) for simulated results at each duration. Human playtests are still needed. No automated exit predictor.

The 80% auction floor remains provisional.

## Verification

From tests/market run `npm install` then `npm test`. The disposable PostgreSQL test stubs Supabase guest identity and Realtime schemas. It never connects to production. For a live check use two separate browser profiles, create and join a lobby, start, submit different orders, confirm only readiness is shared, check that orders cannot be edited after confirmation, and verify both clients advance once. Refresh both and compare balances and fills.

## Finishing and playing again

The results screen ranks the server's final scores. Equal scores share a place, so two joint winners are followed by third place. Abandoned games have no winner or personal record. Completed games show a private score breakdown alongside public ranks. The chart uses each day's closing quotes and held deposits until the last point, which uses the actual final score. The server computes the value of unsold stock using its existing liquidation function. Cash receipts already include trading fees and cash payments. Only outstanding liabilities are deducted from final assets.

The browser stores up to 30 completed results viewed under the current guest identity. Entries contain a room ID, duration, score, place and whether first place was shared. The personal best and win counts only compare the selected duration. Reopening a result never adds a second record. Clearing browser storage removes this list and may also lose the guest session. The inn links to the last recorded result.

Each finished or abandoned match can lead to one rematch. Anyone seated in the original can host. Choose 10, 15 or 30 days. Other players opt in from their results before the new host starts. The normal four-digit invitation also works. A new room gets its own chat, prices, budgets and orders. If everyone leaves the waiting lobby, the link expires and someone can host again. A started room stays linked, but new players can no longer join. Existing participants can return with the same guest session.

The rematch RPC checks the original membership, serializes requests on the finished room and uses the normal room creation and join rules. The join request must reference the advertised lobby UUID. Previewing a rematch never joins a player. The original match, chat and balances stay intact.
