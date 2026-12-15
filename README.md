# Karo3D

Platform to design, share and order custom 3D printed objects.

```
frontend/   Next.js website (port 3000)
backend/    Fastify API + PostgreSQL via Drizzle (port 4000)
docs/       architecture, roadmap, dev log
```

## Run locally

Backend:
```bash
cd backend
cp .env.example .env        # then put your real DATABASE_URL in .env
npm install
npm run db:migrate          # creates / updates the tables in your database
npm run dev                 # http://localhost:4000/health
```

Make yourself an admin (sign up on the website first, then):
```bash
cd backend
npm run make-admin -- you@example.com
```

Tests (use a disposable database, never the real one):
```bash
cd backend && TEST_DATABASE_URL="postgresql://..." npm test
```
Uploaded files are stored privately in `backend/storage` (set `STORAGE_DIR`). Back this folder up, or move to object storage before launch.

Frontend:
```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev                 # http://localhost:3000
```
