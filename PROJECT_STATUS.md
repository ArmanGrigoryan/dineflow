# PROJECT_STATUS – 06 DineFlow

**Status:** complete except the limitations below.

## Links
- Repo: https://github.com/ArmanGrigoryan/dineflow (branch `main`)
- Live demo: https://dineflow-chi-eight.vercel.app (Vercel Hobby + Neon free Postgres, eu-central-1)
- Demo logins (fake): `owner@dineflow.demo` (owner), `staff@dineflow.demo` (staff), password `demo1234`

## Architecture
Same foundation as 01-05, new domain: Category/MenuItem (allergens, dietary tags, availability)/ModifierGroup (min/max)/ModifierOption (price delta, availability), DeliveryZone (fee, free-over, minimum order), Setting (weekday hours, cut-off, prep/delivery minutes, per-slot limit), Order/OrderItem/OrderItemModifier snapshots with accepted/ready/completed timestamps. Pure rules in `src/lib/rules.ts` (hours, slots, cut-off, modifier validation, zones, workflow); `src/lib/orders.ts` prices carts and creates orders in a transaction with an advisory lock per day. Customer tracking and the staff dashboard use `AutoRefresh` polling.

## Verified (actually run)
- `npx vitest run`: 23 passed (hours parsing, slot lists, cut-off/too-soon/closed/outside hours/bad slot/too far, modifier min/max/unavailable/foreign/duplicate options, zones and fees, workflow, server pricing 2070 x 2, client price ignored, unavailable dish, zone minimum order, free delivery, slot capacity incl. cancel frees slot, 4 simultaneous orders for 2 spots -> exactly 2 succeed, workflow with measured timestamps, no cancel once preparing, delivery vs pickup branches).
- Playwright e2e locally: 4 passed (customise burger with a disabled sold-out option, modifier total EUR 20.70, cart, closed Monday has no slots, order for a free slot, tracking page updates itself to "Accepted" within the polling interval after staff accepts, no step skipping, cancel; staff blocked from owner pages; allergens and cut-off text shown; EN/NL/FR homepages).
- Playwright e2e against the production URL: 4 passed.
- `npm run build`, `npx tsc --noEmit`, `npx eslint src prisma` clean; `node scripts/check-i18n.mjs` ok.

## Known limitations
- No emails/payments (simulated). Polling instead of WebSockets. Times are UTC wall-clock.
- No menu item create/delete UI (edit price/availability/allergens only); no photos; no customer accounts or reorder feature.
- Staff dashboard has no charts; "busy periods" not shown. Accessibility audit / Lighthouse not run; layouts not screenshot-reviewed.
- Demo and production share one Neon database; `npx prisma db seed` resets it. E2E runs leave cancelled `e2e-*@example.com` orders behind.

## Next action
Project 07 (CoffeeNow).
