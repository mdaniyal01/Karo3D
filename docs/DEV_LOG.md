# Dev log

## 2026-12-14
- Scaffolded Next.js + TypeScript + Tailwind.
- Added dark-first design tokens (accent green from logo), header with mobile menu, footer, homepage.
- Routes for Explore, Create, Request, Marketplace, Challenges, My Studio, Sign in, Create account exist and are clearly marked "Not built yet".
- Checked: lint, typecheck and production build pass. Not yet checked in a browser.
- Brand assets: transparent logo and mark generated from the supplied logo in `public/brand`. The supplied logo has a white background; a proper vector logo should replace the generated PNG later.

## 2026-12-14 (backend)
- Split into `frontend/` and `backend/` (decision by owner).
- Backend: Fastify, helmet, CORS, cookies, zod-validated env, graceful shutdown.
- Drizzle schema + first migration: users, sessions, models, model_files, custom_requests, custom_request_events.
- Checked: backend typecheck/build, server boots, `/health` returns ok, `/health/db` returns 503 when DB is unreachable. Frontend lint/build still pass.
- Not yet checked: migration against the real Neon database (needs the owner's `.env`).
