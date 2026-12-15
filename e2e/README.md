# Browser end-to-end test

Drives a real Chromium through signup, upload, publish, order, request, admin quotation and the 3D studio.
It writes real rows, so run it only against a disposable database.

1. Start the backend against a throwaway database with `FRONTEND_ORIGIN=http://localhost:3000`.
2. `cd frontend && npm run build && npx next start -p 3000`
3. The script promotes the user `daniyal` to admin with `psql` (see the `execSync` line). Adjust it for your setup.
4. `cd e2e && npm install && npm test`. Screenshots go to `e2e/shots`.
