# Nuvora

Nuvora is a bilingual (English / Persian, LTR / RTL) full-stack e-commerce platform: a Next.js storefront on top of a
NestJS REST API and PostgreSQL. It covers the whole purchase path — catalog, cart, checkout, wallet, payments and
orders — with money handled in exact integer arithmetic and the critical rules enforced by the database itself, not
only by application code.

> **Status:** a personal portfolio project. Payments run through a **mock gateway** behind a swappable adapter, so no
> real money moves. See [Project status](#project-status) before deploying anything publicly.

## Features

**Storefront**
- Category tree with per-category filters (select, multi-select and range), sorting, pagination and search suggestions.
- Product pages with image gallery, specifications and offers from several sellers; each seller offers colour variants
  with their own price and stock.
- Hero slider, product carousels, and display in several currencies (prices are stored in USD and converted for display).
- English and Persian with full RTL support (`next-intl`), Gregorian dates with Latin digits.

**Accounts and security**
- Registration with email verification, sign-in, password reset, password change and email change.
- Server-side sessions with an opaque cookie token, device information, "sign out other devices" and account deletion.
- Role-based access control, temporary account lockout, CSRF protection, rate limiting and strict input validation.
- Account panel: personal information, addresses (up to 10, one default), wishlist, cart, orders, security and wallet.

**Cart and wishlist**
- Guest cart and wishlist kept in the browser and merged into the account on sign-in (idempotent merge).
- Signed-in cart and wishlist stored on the server; quantity changes are confirmed by the server.
- One definition of "orderable stock" (stock minus units reserved by open orders) shared by the product page, the cart,
  checkout and the reservation code.

**Checkout, wallet and payments**
- Two-step checkout: delivery (address, date, time slot) and payment (wallet, gateway or both), with coupon codes.
- Server-side pricing: subtotal, shipping fee, coupon discount and total are always computed by the API.
- Wallet kept in USD cents with an append-only ledger; top-ups, holds, captures and refunds.
- Idempotent order creation (`Idempotency-Key`), 15-minute stock and delivery-slot reservations, and background jobs
  that expire unpaid orders and settle payments whose callback never arrived.
- Signed payment callbacks that are never trusted: the API asks the gateway for the real result before changing anything.

## Tech stack

| Area | Technology |
| --- | --- |
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, next-intl, TanStack Query 5, Zustand 5, React Hook Form, Zod 4, Radix UI, Swiper, Axios |
| Backend | NestJS 12 (ESM), TypeScript, Prisma 7 with the `pg` driver adapter, Zod validation, argon2, Helmet, `@nestjs/throttler`, Nodemailer (SMTP), Swagger |
| Database | PostgreSQL (developed against Neon) with CHECK constraints, partial unique indexes and triggers |
| Testing | Vitest (unit, API end-to-end, PostgreSQL integration), Supertest |
| Tooling | oxlint, TypeScript `tsc --noEmit`, Prisma Migrate |

## Architecture at a glance

```mermaid
flowchart LR
  Browser -->|"same origin /api/*"| Next["Next.js frontend"]
  Next -->|rewrite| API["NestJS API"]
  API --> DB[("PostgreSQL")]
  API -->|SMTP| Mail["Email provider"]
  API <-->|"signed callbacks and verification"| GW["Payment gateway (mock adapter)"]
  Jobs["Background jobs (in the API process)"] --> DB
```

The browser only ever talks to the frontend origin; Next.js forwards `/api/*` to the API. That keeps the session cookie
first-party and removes CORS from the browser flow. More in [docs/architecture.md](docs/architecture.md).

## Repository layout

```
nuvora/
├─ store/
│  ├─ frontend/    Next.js application (src/app, src/features, src/components, messages/)
│  └─ backend/     NestJS API (src/), Prisma schema and migrations (prisma/), tests (test/)
├─ docs/           project documentation
├─ LICENSE
└─ README.md
```

## Getting started

**Prerequisites:** Node.js 24, npm, and a PostgreSQL database you can freely migrate and seed
(a free [Neon](https://neon.tech) project works; so does a local PostgreSQL).

### 1. Backend

```bash
cd store/backend
npm install
cp .env.example .env          # then fill in the values, see "Configuration" below
npx prisma migrate deploy     # applies the migrations to the database in DIRECT_URL
npm run db:seed               # categories, filters, sellers, 71 products with variants, hero slides, currencies
npm run start:dev
```

Seed the default coupons (`NUVO10` for 10 % and `NUVO20` for 20 %). The script refuses to run unless you confirm the
database host it is about to write to:

```bash
COUPON_SEED_URL="<direct database url>" npm run db:seed-coupons -- --confirm-host=<its host name>
```

An administrator account can be created with `npm run db:seed-admin`.

> Use `prisma migrate deploy`, never `prisma migrate dev`: the migrations contain partial indexes and triggers that
> Prisma's schema language cannot describe, and `migrate dev` would propose to remove them. See
> [docs/database.md](docs/database.md).

### 2. Frontend

```bash
cd store/frontend
npm install
echo "BACKEND_URL=http://localhost:<backend port>" > .env.local    # origin of the API, without /api
npm run dev                                                         # http://localhost:3000
```

### 3. Try the purchase flow

1. Create an account and verify the email (outgoing email needs SMTP settings, see [docs/deployment.md](docs/deployment.md)).
2. Add products to the cart, open the cart and continue to checkout.
3. Pick an address and a delivery slot, optionally enter `NUVO10`, and choose wallet and/or gateway.
4. With the gateway you are sent to the mock bank page: choose *success*, *failure* or *cancel*. The result reaches the
   API as a signed callback, exactly as a real gateway would send it.

## Scripts

**Backend** (`store/backend`)

| Script | Purpose |
| --- | --- |
| `npm run start:dev` | Run the API with file watching |
| `npm run build` | `prisma generate` and compile with the Nest CLI |
| `npm run start:prod` | Run the compiled API (`node dist/main`) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | oxlint (type-aware) |
| `npm test` | Unit tests |
| `npm run test:e2e` | HTTP-level tests of the API with the database layer replaced |
| `npm run test:int` | Integration tests on a real PostgreSQL test database (destructive, see [docs/testing.md](docs/testing.md)) |
| `npm run db:seed`, `db:seed-admin`, `db:seed-coupons` | Seed data |

**Frontend** (`store/frontend`)

| Script | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | Linting |
| `npm run test` | Unit tests |

## Configuration

`.env.example` in each app is the complete, authoritative list. The most important variables:

| App | Variable | Meaning |
| --- | --- | --- |
| Backend | `DATABASE_URL` | Runtime connection (a pooled address is fine) |
| Backend | `DIRECT_URL` | Direct (non-pooled) address, used by Prisma Migrate |
| Backend | `DATABASE_URL_TEST` | An **isolated** database for integration tests. Never the same as the two above |
| Backend | `APP_URL` | Public origin of the frontend; used in email links and as an allowed origin |
| Backend | `SMTP_*`, `MAIL_FROM` | Outgoing email |
| Backend | `SHIPPING_FEE_USD`, `SHIPPING_FREE_FROM_USD` | Shipping fee and the free-shipping threshold |
| Backend | `CHECKOUT_RESERVATION_MINUTES`, `CHECKOUT_TIMEZONE` | Reservation lifetime and the time zone of delivery days |
| Backend | `PAYMENT_PROVIDER`, `PAYMENT_ALLOW_MOCK_IN_PRODUCTION`, `PAYMENT_CALLBACK_SECRET` | Payment gateway settings |
| Backend | `CHECKOUT_JOBS_ENABLED`, `CHECKOUT_JOBS_INTERVAL_SECONDS` | Background jobs |
| Frontend | `BACKEND_URL` | Origin of the API; `/api/*` is rewritten to it |

## Testing

| Suite | Where | Tests |
| --- | --- | --- |
| Backend unit | `store/backend/src/**/*.spec.ts` | 634 |
| Backend API end-to-end | `store/backend/test/*.e2e-spec.ts` | 305 |
| Backend PostgreSQL integration | `store/backend/test/*.int-spec.ts` | 114 |
| Frontend unit | `store/frontend/src/**/*.test.ts` | 273 |

Counts are from the last full run (December 2026). The integration suite covers the hard parts: last-unit purchase
races, cancel-versus-expiry races, repeated job runs, duplicate callbacks and the database triggers. Details in
[docs/testing.md](docs/testing.md).

## Documentation

| Document | Contents |
| --- | --- |
| [docs/architecture.md](docs/architecture.md) | System design, backend modules, frontend structure, conventions |
| [docs/frontend.md](docs/frontend.md) | Routes, data fetching, state, i18n, loading and error handling |
| [docs/database.md](docs/database.md) | Data model, constraints and triggers, migration workflow |
| [docs/checkout-and-payments.md](docs/checkout-and-payments.md) | Pricing, order creation, reservations, payments, wallet, background jobs |
| [docs/security.md](docs/security.md) | Authentication, sessions, CSRF, validation, rate limiting, payment trust model |
| [docs/api.md](docs/api.md) | API conventions and the checkout, orders, payments and wallet endpoints |
| [docs/testing.md](docs/testing.md) | Test strategy, how to run each suite, database safety |
| [docs/deployment.md](docs/deployment.md) | Running on a Node host, environment, email, operations runbook |
| [docs/decisions.md](docs/decisions.md) | The main design decisions and why |
| [docs/roadmap.md](docs/roadmap.md) | Known limitations and planned work |

## Project status

Working and tested: catalog, accounts and sessions, cart and wishlist, checkout, wallet, orders, mock payments, and the
background jobs. Things to know before any public deployment:

- **Payments are simulated.** The gateway is a mock. In production it refuses to run unless
  `PAYMENT_ALLOW_MOCK_IN_PRODUCTION=true`, and anyone who can reach the mock bank page can mark a payment as successful.
  A real gateway needs one adapter class (`start`, `verify`, redirect URL); the rest of the system does not change.
- **Background jobs run inside the API process** and need a host where that process stays alive. They are not suited
  to serverless functions.
- The rate limiter keeps its counters in memory, per instance.

The full list is in [docs/roadmap.md](docs/roadmap.md).

## License

The original source code in this repository is proprietary and all rights are reserved by the copyright holder. Public availability does not make the project open source. See [LICENSE](./LICENSE) for the applicable terms.

Third-party packages, tools, and assets remain subject to their respective licenses and terms.
