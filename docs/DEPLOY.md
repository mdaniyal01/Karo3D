# Deploying Karo3D on Vercel (two projects) + Neon + Cloudflare R2

Two Vercel projects from the same GitHub repo:

| Project | Root Directory | Framework |
|---|---|---|
| karo3d (website) | `frontend` | Next.js |
| karo3d-api (backend) | `backend` | Other |

The website calls the backend through `/api` on its own domain (a Vercel rewrite), so login cookies are first-party and a custom domain is not required to start.

## 1. Cloudflare R2 (file storage)
1. Cloudflare dashboard, R2, create bucket `karo3d-files`.
2. R2, Manage API tokens, create a token with Object Read and Write for that bucket. Copy the Access Key ID and Secret Access Key (shown once).
3. Note the S3 endpoint: `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`.
4. Bucket, Settings, CORS policy:
```json
[{ "AllowedOrigins": ["https://YOUR-WEBSITE.vercel.app"], "AllowedMethods": ["GET", "PUT"], "AllowedHeaders": ["*"], "MaxAgeSeconds": 3600 }]
```
Keep the bucket private. Do not enable public access or a public domain.

## 2. Backend project environment variables
| Name | Value |
|---|---|
| `DATABASE_URL` | Neon pooled connection string (the same one in `backend/.env`) |
| `FRONTEND_ORIGIN` | `https://YOUR-WEBSITE.vercel.app` exactly, no trailing slash. Several origins can be separated with commas. |
| `STORAGE_DRIVER` | `s3` |
| `S3_ENDPOINT` | `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` |
| `S3_BUCKET` | `karo3d-files` |
| `S3_ACCESS_KEY_ID` | from the R2 token |
| `S3_SECRET_ACCESS_KEY` | from the R2 token |

Optional: `MAX_UPLOAD_MB` (default 100). `RESEND_API_KEY` and `MAIL_FROM` (for example `Karo3D <no-reply@yourdomain.com>`) turn on password reset emails through Resend; without them admins create reset links by hand from the Users page. `NODE_ENV` and `VERCEL` are set by Vercel itself.
The backend project must be publicly reachable. If opening its URL shows a Vercel login page, turn off Deployment Protection for it (Settings, Deployment Protection).

## 3. Website project environment variables
| Name | Value |
|---|---|
| `NEXT_PUBLIC_API_URL` | `/api` |
| `BACKEND_URL` | `https://YOUR-BACKEND.vercel.app` (no trailing slash) |

Both are read at build time, so redeploy after changing them.

## 4. Database
The backend build applies pending migrations by itself (`vercel.json` runs `node dist/db/migrate.js` after the build), so a deploy always brings the database up to date first. For local work run `npm run db:migrate`. Make the first admin from your computer with `DATABASE_URL` in `backend/.env`: `npm run make-admin -- you@example.com`.

## 5. Check it works
1. `https://YOUR-WEBSITE.vercel.app/api/health` shows `{"status":"ok"}`, and `/api/health/db` too.
2. Sign up, upload an STL, open it and rotate it.
3. Browser developer tools, Network: the upload goes to `r2.cloudflarestorage.com` (a `PUT`), not to your site.

## Known limits on Vercel
- Vercel Hobby is for non-commercial use. Move to Pro before taking real orders.
- Rate limits are counted per running instance, so they are a soft guard only.
- Serverless functions have memory and time limits. Models near the 100 MB limit may be slow. STEP/3MF conversion will need a separate worker later.
- Preview deployments have other URLs. Add them to `FRONTEND_ORIGIN` (comma separated) to test on them.
