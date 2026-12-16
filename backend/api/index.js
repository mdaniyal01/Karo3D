// Vercel serverless entry. Vercel builds src/ into dist/ first (see vercel.json buildCommand).
import { buildApp } from "../dist/app.js";

let ready;

export default async function handler(req, res) {
  ready ??= buildApp().then(async (app) => {
    await app.ready();
    return app;
  });
  const app = await ready;
  app.server.emit("request", req, res);
}
