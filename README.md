# WaselOps

Operations platform for cash-on-delivery (COD) sellers in Morocco: orders, phone confirmation, deliveries,
stock, carrier payouts and real profit. The interface is in French; amounts are in dirhams by default.

Next.js 16 (App Router, server actions) · React 19 · TypeScript · Prisma 6 · PostgreSQL · Tailwind 4

## Getting started

Requires Node.js 22.12 or later (22 or 24). No database to install: the project ships an embedded PostgreSQL for development.

```bash
npm install
cp .env.example .env      # then fill in AUTH_SECRET and CREDENTIALS_ENCRYPTION_KEY
npm run db:local          # PostgreSQL on 127.0.0.1:5433, leave it running
```

In a second terminal:

```bash
npm run db:migrate
npm run db:seed           # optional: two demo shops
npm run dev               # http://localhost:3000
```

The demo accounts are listed at the top of [prisma/seed.ts](prisma/seed.ts). They are for development only.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Development server, production build, production server |
| `npm run lint` / `typecheck` | ESLint, TypeScript |
| `npm test` | Unit and integration tests, on their own database (`waselops_test_utf8`) |
| `npm run test:e2e` | Browser tests against the production build, on their own database (`waselops_e2e`). Run `npm run build` first |
| `npm run db:local` | Embedded PostgreSQL |
| `npm run db:migrate` | Apply pending migrations |
| `npm run db:seed` | Load the demo data |
| `npm run db:convert-utf8` | Convert an older local database to UTF-8 (see below) |
| `npm run bootstrap:admin` | Create the platform administrator from the `SUPER_ADMIN_*` variables |

Both test commands need `npm run db:local` to be running. Neither touches the development database.
The browser tests use the installed Microsoft Edge on Windows; elsewhere run `npx playwright install chromium` once.

## How it is organised

```
prisma/            schema, migrations, demo data
src/app/           pages, server actions, API routes
src/components/    interface, by area
src/lib/auth/      sessions, roles, access checks
src/lib/domain/    business rules: orders, stock, shipments, payouts, finance, plans
src/lib/queries/   read models for the pages
src/lib/integrations/  email, storage, messaging, payments, carriers
tests/             unit, integration, e2e
```

### Rules worth knowing

- **Every query is scoped to a shop.** Tenant data carries a `businessId`, taken from the session and never from
  the request. Permissions live in `src/lib/auth/rbac.ts` and are checked on the server.
- **Money is stored in integer centimes.** Use the helpers in `src/lib/money.ts`; never use floats.
- **Stock is a ledger.** Each order line remembers how much stock it actually took, so cancelling or returning an
  order gives back exactly that amount, once. An order larger than the stock is accepted and the shortage is reported.
- **Delivered does not mean paid.** When a carrier collects the cash, the order becomes revenue only once a payout
  is recorded under *Versements COD*. The gap between expected and received is shown, not booked as an expense.
- **Net profit** = cash collected − product costs − delivery and return costs − recorded expenses.

## Configuration

Every variable is described in [.env.example](.env.example). The optional integrations stay off until configured:

| Integration | Without configuration |
| --- | --- |
| Email (SMTP) | Messages are written to `.mail-outbox/` |
| Images (Cloudinary) | Files are stored in `.uploads/`, for development only |
| WhatsApp, SMS | The agent sends the message from their own phone |
| Payment | Development: test mode, no money moves. Production: paid plans are refused |

## Older local databases and Arabic text

Databases created on Windows by earlier versions of this project may use the WIN1252 encoding, which cannot store
Arabic. `npm run db:local` warns when that is the case. Stop the app, keep `db:local` running, then:

```bash
npm run db:convert-utf8
```

It copies everything to a new UTF-8 database, compares the row counts, applies pending migrations and swaps the two.
The original is kept as `waselops_win1252_backup`.

## Going to production

- Use a managed PostgreSQL in UTF-8, and run `npm run db:migrate` at each release.
- Generate fresh `AUTH_SECRET` and `CREDENTIALS_ENCRYPTION_KEY` values. Losing the second one makes the stored
  carrier credentials unreadable.
- Configure SMTP and Cloudinary: the fallbacks write to the local disk.
- Do not run the demo seed. Create the administrator with `npm run bootstrap:admin`.
- `GET /api/health` answers 200 when the app reaches its database, 503 otherwise.

### Known limits

- The rate limiter (`src/lib/rate-limit.ts`) lives in memory, so it suits a single server. Move it to Redis before
  running several.
- There is no live payment gateway. Connect one in `src/lib/integrations/payments.ts` before charging customers.
  Until then a production server only accepts the free plan. `ALLOW_TEST_BILLING="true"` lifts this for a demonstration.
- A paid plan falls back to the free one three days after `currentPeriodEnd`. The gateway webhook must move that date
  forward at each renewal.
- Order and user limits are enforced per plan. The feature lists shown on the pricing page are not: every plan can
  use every feature.
