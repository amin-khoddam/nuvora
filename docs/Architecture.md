# Architecture

## Overview

Nuvora is two applications and one database:

- **Frontend** (`store/frontend`): a Next.js App Router application that renders the storefront, the checkout and the
  account panel.
- **Backend** (`store/backend`): a NestJS REST API that owns every business rule: pricing, stock, money, sessions,
  payments.
- **PostgreSQL**: the source of truth. Important invariants are enforced here too (constraints, unique indexes,
  triggers), so a bug in application code cannot silently corrupt money or stock.

```mermaid
flowchart LR
  Browser -->|"same origin /api/*"| Next["Next.js frontend"]
  Next -->|rewrite| API["NestJS API"]
  API --> DB[("PostgreSQL")]
  API -->|SMTP| Mail["Email provider"]
  API <-->|"signed callbacks and verification"| GW["Payment gateway (mock adapter)"]
  Jobs["Background jobs (in the API process)"] --> DB
```

### Same-origin API

The browser calls `/api/*` on the frontend's own origin. `next.config.ts` rewrites those paths to
`${BACKEND_URL}/api/*`. Consequences:

- The session cookie is **first-party**; the browser never makes a cross-site request to the API.
- CORS is not part of the browser flow at all.
- CSRF protection can be strict (see [security.md](security.md)).
- The API can live on any host without the browser knowing.

## Repository layout

```
store/
├─ frontend/
│  ├─ messages/                 en.json, fa.json (next-intl)
│  └─ src/
│     ├─ app/[locale]/          routes (App Router)
│     ├─ features/              one folder per feature (see below)
│     ├─ components/ui/         shared UI primitives
│     ├─ i18n/                  routing and navigation helpers
│     └─ lib/                   API client, errors, shimmer, money and date helpers
└─ backend/
   ├─ prisma/                   schema.prisma, migrations/, seed scripts
   ├─ src/                      application code (modules below)
   └─ test/                     e2e and integration tests, helpers
```

## Backend

The API is a NestJS 12 application written as ESM (relative imports end in `.js`). Each folder under `src/` is a
module with a clear responsibility:

| Module | Responsibility |
| --- | --- |
| `config` | Environment parsing and validation. The app refuses to start with an invalid configuration |
| `prisma` | Prisma client (PostgreSQL via the `pg` driver adapter) and the startup schema guard |
| `common` | Validation pipes (Zod), exception filter, shared decorators |
| `auth` | Registration, sign-in, sessions, email verification, password reset, CSRF guard, RBAC |
| `account` | Profile, addresses, email change, account deletion |
| `shop` | Catalog: categories, filters, products, hero slides, currencies and exchange rates, search suggestions |
| `cart` | Server cart and wishlist, guest-cart merge |
| `money` | Exact money arithmetic and currency conversion |
| `wallet` | Wallet balance, append-only ledger, holds, captures, releases, refunds |
| `inventory` | Atomic stock reservation, confirmation and release |
| `delivery` | Delivery dates, time slots and their optional capacity |
| `checkout` | Pricing, coupons, shipping, order creation and order queries |
| `payments` | Gateway adapter, callbacks, settlement, top-ups, background jobs |

### Conventions

- **Validation at the edge.** Every body, query and parameter goes through a Zod pipe (`ZodBody`, `ZodQuery`,
  `ZodParam`). Unknown fields are rejected.
- **One error shape.** Every error response has `statusCode`, `code`, `message`, `path` and `timestamp`. Unexpected
  errors are logged with a trace id and reach the client only as a generic 500.
- **Services own transactions.** Controllers are thin; a service opens a Prisma transaction, and the inventory, wallet
  and delivery services take the transaction client so everything commits or rolls back together.
- **State changes are conditional updates.** Instead of "read, decide, write", code writes
  `UPDATE … WHERE status = <expected>` and checks how many rows changed. That is what makes repeated or concurrent
  calls safe (see [checkout-and-payments.md](checkout-and-payments.md)).
- **Lock order is fixed** wherever several rows are locked (variants are always locked in sorted order), which rules
  out deadlocks between concurrent orders.

## Frontend

### Structure

Code is organised by feature, not by file type:

```
src/features/<feature>/
├─ api/          service functions (Axios) and Zod schemas that parse every response
├─ hooks/        TanStack Query hooks and feature logic
├─ components/   UI of the feature
├─ lib/          pure functions (easy to unit-test)
├─ store/        Zustand stores, when client state is really needed
└─ query-keys.ts
```

Features: `shop`, `cart`, `auth`, `account`, `checkout`, `orders`, `finance` (wallet).

### Data and state

- **Server state** lives in TanStack Query. Query keys are defined once per feature and include the locale and
  currency where the response depends on them.
- **Responses are validated.** Each service function parses the response with a Zod schema, so a change in the API
  shows up as a clear error instead of a broken screen.
- **Client state** is small: the guest cart and wishlist (`localStorage`, merged on sign-in) and the checkout
  selection (in memory only, so a reload never resurrects an old choice).
- **The server is the source of truth for anything that matters**: prices, stock, totals, order and payment status.
  The browser never calculates money that is then trusted.

More in [frontend.md](frontend.md).

## Background jobs

Order expiry and payment reconciliation run as timers inside the API process (`setInterval`, `unref`'d). Every job is
a conditional, idempotent update, and rows are claimed with `FOR UPDATE SKIP LOCKED`, so several instances (or
overlapping runs) never do the same work twice. Because they live in the process, the API must run on a host that
keeps it alive. Details in [checkout-and-payments.md](checkout-and-payments.md#background-jobs).

## Build and runtime

- Backend: `npm run build` runs `prisma generate` and the Nest compiler; `node dist/main` runs it. Node 24.
- Frontend: `next build`; outside Vercel `output: "standalone"` is enabled so the app can run from a small bundle.
- Migrations are applied by hand with `prisma migrate deploy`, never as a side effect of starting the app.
