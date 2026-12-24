# VPS (long-running process)

```bash
cd store/backend
npm ci
npm run build            # prisma generate && nest build
npx prisma migrate deploy  # with DIRECT_URL set, after reading the SQL
node dist/main           # run under systemd or pm2, behind a reverse proxy (TRUST_PROXY=1)
```

- Env: `backend.vps.env.example`. `CHECKOUT_JOBS_ENABLED=true`: expiry, reconciliation and cleanup run in the process.
- Run one instance, or several: the jobs lock rows (`SKIP LOCKED`), so several instances are safe.
  The in-memory rate limiter is per instance, so put a rate limit on the reverse proxy if you run several.
- The frontend can stay on Vercel (`BACKEND_URL=https://<api origin>`) or run with `output: "standalone"`.