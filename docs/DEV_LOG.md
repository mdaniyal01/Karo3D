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

## 2026-12-17 (remaining modules)
- Payments (manual, suits Pakistan): customer submits transaction ID after approving a quotation; admin verifies and confirms, rejects or refunds. Production start is blocked without a confirmed payment (cash on delivery counts; an admin can skip the check, which is logged). Admin sets the payment instructions customers see. Finance page: confirmed revenue, refunds, pending, by month and by method, progress toward PKR 1 crore.
- Manufacturing: printers (status, materials, colours, build volume), print queue and jobs (start, complete, fail with reason, requeue, cancel), one running job per printer, estimated finish time, filament used, failure rate. Completing a job moves the linked order or request to quality check and notifies the customer.
- Challenges: admin creates; users enter one public model each; votes (not for own entry); winner chosen after the end and notified.
- Remix: creator opts in per model. The remixer gets a private copy with credit shown on the new model page; the creator is notified. Note: allowing remix hands the remixer a copy of the original file.
- Password reset by email (Resend, optional) with one-hour single-use links that also end all sessions; change password; admin can generate a reset link to share by hand (for example on WhatsApp).
- Vercel backend build now applies database migrations automatically.
- Tests: 65 backend tests pass (new: payments, manufacturing, challenges, remix, passwords). Browser run of 23 steps passed twice on the production-like setup (proxy), no console errors, no rate-limit rejections.
- The earlier React hydration warning (#418) was traced: Playwright's screenshot adds an inline `caret-color` style to inputs, which differs from the server HTML if a screenshot happens before hydration. It is a test artefact, not an app bug. Reproduced 1 in 12 with screenshots, 0 in 8 without.

### Still not built
- Online payment gateway, creator earnings and payouts, business expenses in finance.
- Email verification. Print partner network. Reviews. Text, sketch, extrude, fillet and chamfer in the studio. 3MF/STEP preview. Wall thickness and support analysis.
- Server-rendered model pages (SEO, link previews). Object storage must be configured (R2) before uploads work on Vercel.

## 2026-12-18 (visual upgrade)
- Home page rebuilt: 3D hero where a vase prints layer by layer (layer counter, hot end, glowing print front, drag to rotate), five-step "idea to object" timeline, three paths with tilt and pointer light, live boolean demo (join, cut out, overlap) using the same code as the studio, use cases, a real community feed (or an honest empty state), closing call to action, new footer. No invented numbers or testimonials.
- Motion: scroll reveals (content visible if scripts fail), page fade-in on navigation, button and card hover states. All respect "reduce motion".
- Performance: 3D scenes only render while on screen; phones and low-core machines get a lighter model and lower pixel ratio; pixel ratio drops automatically if the frame rate falls.
- Found and fixed: intermittent React hydration errors in production (about 1 in 5 page loads). Cause: `cacheComponents` (partial prerendering) from the starter template. Turned off: 0 errors in 48 loads, 23 browser steps pass.
- Fixed: `useFrame` used outside the Canvas in the boolean demo; logo had a black box (blend mode); grey slab before the use-case grid revealed.

## 2026-12-19 (premium pass, loading page to last page)
- Intro splash: plain HTML (paints with the first frame). The hexagon draws, the logo shines in, and the progress is real: it finishes only after the page and fonts have loaded (minimum about 1.5 s). Skipped for repeat page loads in the same session and for people who prefer reduced motion (checked in a browser). If scripts never run, it removes itself after 9 s.
- Route progress line across the top while changing pages. Branded spinner and shimmer skeletons instead of "Loading…" text. Custom 404 and error pages.
- Header gets a stronger blur and border after scrolling.
- Sign in and sign up: split screen with a live 3D cut and honest reasons to join.
- Explore: search with icon, category chips, sort switch, skeleton grid, staggered card entrance.
- Model page: viewer controls (auto rotate, wireframe, reset view, fullscreen) and a real size read-out. Studio: icons on the toolbar and a status bar (object count, selected size, grid). Request form: four numbered sections and a "what happens next" panel. Admin numbers count up. Page headers share one banner with the blueprint grid.
- Found while reviewing: the request page promised "message us", which is not built. Wording corrected. "1 likes" now reads "1 like".
- Browser run: 23 steps pass, no console errors. Not tested: real GPUs, phones, Safari, Firefox.

### 2026-12-19 later: mobile and hydration
- Mobile check of 9 pages (signup, studio, explore, request, challenges, editor, admin, admin orders, model): found sideways overflow on the model page (the 3D canvas stretched the grid column). Fixed with a `minmax(0, 1fr)` column. On phones the model page now shows the viewer, then title and buttons, then comments.
- Hydration errors on production pages (about 1 in 5 loads on /signup) had a second cause after the cacheComponents fix: the header rendered "Sign in / Create account" because `/auth/me` answered before React hydrated the header, while the server HTML had nothing there. Fixed in `useAuth`: during hydration every component sees "unknown" (matches the server), and the real user only afterwards. Measured on /signup: 13 errors in 24 loads before, 0 in 24 after. Also 0 in 30 loads on 5 other pages.
- The splash progress number is changed directly by a script while React hydrates, so those two elements opt out of the hydration check.
