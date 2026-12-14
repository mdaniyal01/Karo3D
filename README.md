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
npm run db:migrate          # creates the tables in your database
npm run dev                 # http://localhost:4000/health
```

Frontend:
```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev                 # http://localhost:3000
```
