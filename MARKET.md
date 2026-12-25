# Valoria · Merchant Exchange

Run `supabase/migrations/202612250001_market.sql` after Milestone 1, once in the Valoria project's SQL editor. It is transactional and can be reapplied. Do not rerun the original setup. Existing matches begin on trading day 1 with their members and messages intact. Update any cached tabs by refreshing.

## Invitations

New lobbies draw from 0000–9999. Treat a code as text to preserve zeros. The legacy option accepts ten-character invitations. Codes apply to waiting lobbies only. Starting a match frees its number. The original browser resumes a match by room UUID and guest identity. Share codes privately. There are only 10,000 combinations and the per-guest throttle (eight join attempts and five creations per minute) cannot stop guesses from multiple identities. Add gateway rate limits or host approval before wider release.

## Prototype rules

Each merchant begins with £2,000 and empty stock. Opening prices are Wheat £20, Wood £40, Iron £80, Silk £100, Spices £60 and Gems £150. Pick a good, enter units and a limit, then add the order. Up to four different goods may be traded each day, one order per good. Editing replaces the earlier order. Unsubmitted drafts stay in this browser. End Day submits privately. You can unlock until the last merchant commits. An empty day is allowed. A disconnected player must return to finish the day.

The server reserves against starting stock and cash at the limit plus fees. Sales cannot fund today's purchases. The last submission settles the whole book in one locked transaction. Eligible orders share finite volume proportionally with background merchants. Orders expire that day. Fees are 0.5% per filled order, rounded to the nearest £5. At the end, cash plus depth-adjusted liquidation at an independent benchmark determines rank. Equal high scores share first place.

## Design and scope

Based on the v33 simulation. This prototype uses independent uniform daily shifts of −15% to +15% and fixed background depth instead of the simulator's persistent trends, weather and supply paths. Price steps, volume/imbalance scoring, daily price guards, proportional fills and independent liquidation follow the simulator design. Ties use a fresh server seed. The 1,000-unit and £100,000 limit bounds protect arithmetic. The prototype needs fresh balance testing at all durations. No automated exit predictor.

Later work includes disconnection voting, historical liquidity, businesses, news and investigations, misinformation, special auctions, royal contracts and Treasure Hunt. Retain the experimental 80% auction floor, independently priced Crown budgets and persistent default debt for review when those systems are built.

## Verification

From tests/market run `npm install` then `npm test`. The disposable PostgreSQL test stubs Supabase guest identity and Realtime schemas. It never connects to production. For a live check use two separate browser profiles, create and join a lobby, start, submit different orders, confirm only readiness is shared, unlock then resubmit, and verify both clients advance once. Refresh both and compare balances and fills.
