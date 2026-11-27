# DineFlow – flower shop ordering and delivery demo

A demo flower shop with a cart, checkout, delivery zones, stock control and a staff order queue. **Fictional business, demo data only.**
Languages: English (default), Dutch, French (`/en`, `/nl`, `/fr`).

## What it does
- **Customer:** browse bouquets, plants and seasonal flowers (stock and season shown), pick a size, add to cart (kept in the browser), then check out: delivery to a postcode zone or pickup, recipient details, a date and time window, a gift message and notes. Payment is **simulated**. A private link shows live order status and allows cancelling until preparation starts.
- **Server-side rules:** every cart line is priced from the database; delivery zone and fee come from the postcode (fee waived above a threshold in the city zone, never for pickup); the date must respect lead time, closed weekdays and valid windows; each date + window has a maximum number of orders; seasonal products cannot be ordered out of season.
- **Stock safety:** stock is decremented atomically (`UPDATE ... WHERE stock >= qty`) inside a transaction, so simultaneous orders can never oversell, a failed line rolls the whole order back, a database `CHECK` keeps stock non-negative, and cancelling restores stock.
- **Staff admin (`/en/admin`):** dashboard (orders today, open orders, sales from demo data, best sellers, low-stock alerts, upcoming delivery/pickup workload), orders with search/filter and the workflow **placed -> accepted -> preparing -> ready -> out for delivery -> delivered** (pickup skips "out for delivery"; cancel only before preparing), a **print-friendly preparation sheet** per date, and for owners: products/variants (price, stock, low-stock level, active), delivery zones and the activity log.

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
npm test                    # unit + integration tests (integration tests use the database in .env; stock is restored afterwards)
npm run build && npx playwright test   # end-to-end workflow (BASE_URL=... to test a deployment)
node scripts/check-i18n.mjs # EN/NL/FR dictionaries have identical keys
```

## Deployment (free tier)
Vercel (Hobby) + Neon (free Postgres). Set `DATABASE_URL` (pooled), `DIRECT_URL`, `AUTH_SECRET`, `AUTH_TRUST_HOST=true`, `NEXT_PUBLIC_SITE_URL` in the Vercel project settings, then deploy.

## SEO and privacy notes
Unique titles/descriptions, canonical + hreflang, Open Graph, `sitemap.xml`, `robots.txt`, Schema.org JSON-LD (`Florist`, `Product` with `Offer` availability); no invented address, rating or phone. Cart, checkout, order-token, lookup, login and admin pages are `noindex`; admin/login/order paths are disallowed in robots and none are in the sitemap. Technical SEO does not guarantee rankings.
Collected data: buyer name/email/optional phone, recipient name/optional phone, delivery address, gift message. No card data is ever collected. The privacy page is a placeholder to replace before real use.

## Simulated / simplified
- No emails, no payments. Product images are drawn illustrations.
- Times are shop-local dates; no timezone/DST handling. Product catalogue editing is limited to price, stock, low-stock level and active flag (no create/delete UI).
