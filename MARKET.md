# Valoria · Merchant Exchange

Run `supabase/migrations/202612250001_market.sql` after Milestone 1, once in the Valoria project's SQL editor. It is transactional and can be reapplied. Do not rerun the original setup. Existing matches begin on trading day 1 with their members and messages intact. Then apply `202612250002_ledger.sql` followed by `202612250003_businesses.sql`, each once. Existing merchants start with no businesses. Refresh cached tabs. The ledger migration preserves the latest known close and records every future close, including days without trades.

## Invitations

New lobbies draw from 0000–9999. Treat a code as text to preserve zeros. The legacy option accepts ten-character invitations. Codes apply to waiting lobbies only. Starting a match frees its number. The original browser resumes a match by room UUID and guest identity. Share codes privately. There are only 10,000 combinations and the per-guest throttle (eight join attempts and five creations per minute) cannot stop guesses from multiple identities. Add gateway rate limits or host approval before wider release.

## Prototype rules

Each merchant begins with £2,000 and empty stock. Opening prices are Wheat £20, Wood £40, Iron £80, Silk £100, Spices £60 and Gems £150. Pick a good, enter units and a limit, then add the order. Up to four different goods may be traded each day, one order per good. Editing replaces the earlier order. Unsubmitted drafts stay in this browser. End Day submits privately. Review the sheet before confirming. Confirmation locks it for the day, including an empty sheet. An empty day is allowed. If someone leaves before submitting, the remaining players can wait for them or vote to abandon after the grace period.

The server reserves against starting stock and cash at the limit plus fees. Sales cannot fund today's purchases. The last submission settles the whole book in one locked transaction. Eligible orders share finite volume proportionally with background merchants. Orders expire that day. Fees are 0.5% per filled order, rounded to the nearest £5. At the end, rank is based on cash, stock liquidation at an independent depth-adjusted benchmark and business value less outstanding maintenance. Equal high scores share first place.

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

## Design and scope

Based on the v33 simulation. This prototype uses independent uniform daily shifts of −15% to +15% and fixed background depth instead of the simulator's persistent trends, weather and supply paths. Price steps, volume/imbalance scoring, daily price guards, proportional fills and independent liquidation follow the simulator design. Ties use a fresh server seed. The 1,000-unit and £100,000 limit bounds protect arithmetic. The prototype needs fresh balance testing at all durations. No automated exit predictor.

Later work includes historical liquidity, news and investigations, misinformation, special auctions, royal contracts and Treasure Hunt. Retain the experimental 80% auction floor, independently priced Crown budgets and persistent default debt for review when those systems are built.

## Verification

From tests/market run `npm install` then `npm test`. The disposable PostgreSQL test stubs Supabase guest identity and Realtime schemas. It never connects to production. For a live check use two separate browser profiles, create and join a lobby, start, submit different orders, confirm only readiness is shared, check that orders cannot be edited after confirmation, and verify both clients advance once. Refresh both and compare balances and fills.
