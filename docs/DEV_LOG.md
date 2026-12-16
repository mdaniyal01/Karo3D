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

## 2026-12-15 (product build)
- Backend: model uploads (STL/OBJ/GLB/glTF/3MF/STEP) with content validation, size and watertight check, GLB preview generation; originals never overwritten.
- Per-model permissions: visibility, download policy, print policy. Private models return 404 to everyone else. Original download is blocked unless the creator allows it.
- Community: likes, bookmarks, comments, follows, profiles, notifications, reports.
- Custom requests with attachments, quotation and approval, status history, notifications.
- Print orders from public models (permission checked on the server), manual quotation, approval, production steps, event trail. Orders keep their record if the model is deleted.
- Admin: stats, requests, orders, models (hide/feature), users (suspend/role), reports, materials, audit log. First admin via `npm run make-admin`.
- 3D studio: shapes, move/rotate/scale gizmos, size in mm, join/cut/overlap (three-bvh-csg), undo/redo, beginner/pro mode, STL export, save and reopen. Saved designs enter the same library (source = editor) with project file + exported STL + preview.
- Tests: 37 backend integration tests pass; a real Chromium end-to-end run (17 steps, `e2e/`) passes with no console errors. Home, explore, model page, studio and mobile layout checked from screenshots.
- Fixed from testing: 3D preview camera cropped models; header wrapped at 1360px; dim input text; empty-body JSON POST.

### Known limits
- 3MF and STEP: stored, no preview and no mesh check yet (needs a conversion worker with OpenCascade).
- The web preview is derived from the original. For GLB/glTF uploads it is a copy, so making such a model public shares that file for viewing even when downloads are off.
- Model and profile pages are client-rendered: no server-side SEO or link previews yet.
- Files are on local disk. Move to object storage (R2/S3) before production.
- No payments, password reset, email verification, printer queue, challenges or remix.
- Mesh check is basic (closed edges). Wall thickness, overhangs and supports are not checked.

## 2026-12-16 (Vercel deployment readiness)
- Storage: driver for S3 compatible buckets (Cloudflare R2). Local disk remains for development.
- Direct uploads: browsers send large files straight to the bucket with a short-lived signed link (Vercel functions accept only 4.5 MB requests). The API then validates, measures and files them. Keys are tied to the uploading user; temporary copies are deleted.
- Downloads and previews redirect to short-lived signed links after the permission check. The viewer asks for a signed preview link first.
- Backend runs as a Vercel serverless function (`backend/api/index.js`, `vercel.json`). Tested over real HTTP locally: production cookie flags (Secure, HttpOnly, SameSite=Lax) and the Origin check work.
- Website proxies `/api/*` to the backend (rewrite), so cookies are first-party without a custom domain.
- Rate limits: global limit raised from 120 to 600 per minute, `/auth/me` and `/config` exempt. A 429 on page load looked like being signed out (found in the browser test); the website now retries once.
- Tests: 46 backend tests (9 against a fake S3 server). Browser run (17 steps) on the production-like setup (proxy + bucket uploads) passed twice with no console errors. One React hydration warning (#418) appeared once in the first run and did not reproduce in later runs.
