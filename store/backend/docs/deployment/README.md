# Deployment

Nuvora is two apps: `store/frontend` (Next.js) and `store/backend` (NestJS). Everything that depends on the
host is in one place, so moving between hosts changes configuration, not code.

| Host profile | Frontend | Backend | Background jobs |
| --- | --- | --- | --- |
| **Vercel** (see `vercel.md`) | Vercel | Vercel (serverless) | Not alive between requests: an outside scheduler calls `GET /api/internal/jobs/checkout` |
| **VPS** (see `vps.md`) | Vercel or the same VPS | Long-running Node process | Run by themselves (`CHECKOUT_JOBS_ENABLED=true`) |

Only these things are specific to Vercel: the root `vercel.json` and the dashboard settings in `vercel.md`.
The rest (build, env validation, the jobs endpoint, SMTP email) works the same on every host.

Environment examples: `backend.vercel.env.example`, `backend.vps.env.example`. Never commit real values.