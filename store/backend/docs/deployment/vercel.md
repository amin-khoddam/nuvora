# Vercel

- Root `vercel.json` defines two services: `frontend` (`store/frontend`) and `backend` (`store/backend`).
  `/api/*` goes to the backend, everything else to the frontend, so the browser only talks to one origin
  and the session cookie is first-party.
- Backend env: see `backend.vercel.env.example`. `CHECKOUT_JOBS_ENABLED=false` (no process stays alive).
- Jobs: cron-job.org calls `GET https://<domain>/api/internal/jobs/checkout` every minute with
  `Authorization: Bearer <CRON_SECRET>`. Use the Production domain (previews are behind Vercel login).
- Migrations are never run by the deployment. Run `npx prisma migrate deploy` from a developer machine
  with `DIRECT_URL` pointing at the database, after reading the SQL.
- Smoke test: `GET /api/shop/currencies` (200), the jobs endpoint without the secret (401), and one
  registration whose email arrives with a link to the production domain.

## Switching to a VPS

1. Follow `vps.md`. Set `CHECKOUT_JOBS_ENABLED=true` on the VPS backend.
2. Stop the cron-job.org job (or leave it: it is harmless and repeats work the jobs already do).
3. Point the frontend's `BACKEND_URL` at the VPS and keep `/api` rewritten to it (`next.config.ts`).
4. Remove `vercel.json`.