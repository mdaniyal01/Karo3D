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

## 2026-12-14 (authentication)
- Backend: `/auth/signup`, `/auth/login`, `/auth/logout`, `/auth/me`.
  - Passwords hashed with scrypt (Node built-in). Login takes equal time for unknown emails and returns one generic error.
  - Sessions: random token in an httpOnly SameSite=Lax cookie; only the SHA-256 hash is stored in the database; 30 day expiry.
  - Rate limit (10/min on auth routes, 120/min elsewhere), Origin check on writes, zod validation, suspended accounts blocked.
- Frontend: API client, AuthProvider, working Sign in / Create account pages, header shows signed-in state, My Studio requires login.
- Tests: 9 backend integration tests (`npm test` with `TEST_DATABASE_URL` set to a disposable database). All pass on local PostgreSQL 16. Curl check of CORS preflight, cookie flags, me and logout also passed.
- Not yet checked: the website forms in a real browser; password reset and email verification (not built).
- Fixed while testing: JSON POST with an empty body (logout) was rejected by Fastify.
