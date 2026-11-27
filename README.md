# DineFlow – restaurant online ordering demo

A demo restaurant website with a customisable menu, pickup or delivery ordering and a live kitchen/staff queue. **Fictional business, demo data only.**
Languages: English (default), Dutch, French (`/en`, `/nl`, `/fr`).

## What it does
- **Customer:** browse the menu with allergen and dietary labels (demo content, not an assurance), customise a dish with modifier groups (required single choice, optional extras with a maximum, sold-out options disabled), add to an order (kept in the browser), then check out for pickup or delivery. Pick a date and one of the **15-minute time slots that are really available**: slots follow opening hours, stop at the cut-off before closing, respect minimum preparation time (plus extra for delivery) and the per-slot order limit. Payment is **simulated**. The private tracking link updates itself every few seconds (polling) and allows cancelling until preparation starts.
- **Server-side rules:** every line is priced from the database (base price + chosen modifier prices); modifier minimum/maximum and availability are enforced; delivery zone, fee, free-delivery threshold and zone minimum order come from the postcode; opening hours, cut-off, lead time, 7-day horizon and slot capacity are checked again when the order is placed (an advisory lock per day keeps simultaneous orders within the slot limit).
- **Staff admin (`/en/admin`):** live dashboard (incoming orders with one-click next step, sales estimate from demo data, average preparation time measured from real accepted/ready timestamps, popular dishes, recent history), orders list (active/history, search, workflow **received -> accepted -> preparing -> ready -> out for delivery / picked up -> completed**, cancel only before preparing), and for owners: menu management (price, availability, allergens, option availability), opening hours and rules, delivery zones, activity log.

## Stack
Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · PostgreSQL + Prisma 7 · Auth.js (credentials) · Zod · Vitest · Playwright

## Setup
```bash
npm install
cp .env.example .env        # fill DATABASE_URL, DIRECT_URL, AUTH_SECRET
npx prisma migrate deploy   # create tables
npx prisma db seed          # demo data (this also RESETS the database)
npm run dev
```
Local PostgreSQL option: `docker run -e POSTGRES_PASSWORD=pw -p 5432:5432 postgres:16`, then use `postgresql://postgres:pw@localhost:5432/postgres` for both URLs.

Demo logins (fake accounts, password `demo1234`): `owner@dineflow.demo` (owner), `staff@dineflow.demo` (staff).
**Reset the demo:** `npm run db:seed` wipes everything and recreates the demo data.

## Tests
```bash
npm test                    # unit + integration tests (integration tests use the database in .env; settings are restored afterwards)
npm run build && npx playwright test   # end-to-end workflow (BASE_URL=... to test a deployment)
node scripts/check-i18n.mjs # EN/NL/FR dictionaries have identical keys
```

## Deployment (free tier)
Vercel (Hobby) + Neon (free Postgres). Set `DATABASE_URL` (pooled), `DIRECT_URL`, `AUTH_SECRET`, `AUTH_TRUST_HOST=true`, `NEXT_PUBLIC_SITE_URL` in the Vercel project settings, then deploy.

## SEO and privacy notes
Unique titles/descriptions, canonical + hreflang, Open Graph, `sitemap.xml`, `robots.txt`, Schema.org JSON-LD (`Restaurant` with opening hours generated from the real settings, `Menu`/`MenuSection`/`MenuItem` with offers and diet); no invented address, rating or phone. Cart, checkout, tracking, lookup, login and admin pages are `noindex`, disallowed in robots and not in the sitemap. Technical SEO does not guarantee rankings.
Collected data: name, email, optional phone, delivery address (delivery only), notes. No card data. The privacy page is a placeholder to replace before real use.
**Allergen data in the seed is sample content.** A real restaurant must verify allergens for every dish; the menu is editable by the owner.

## Simulated / simplified
- No emails, no payments. Dish images are drawn illustrations. Tracking and the kitchen queue use polling every 8 seconds (no WebSockets).
- Shop times are interpreted as UTC wall-clock (no timezone/DST handling).
