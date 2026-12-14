import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import Fastify from "fastify";
import { ZodError } from "zod";
import { env } from "./config/env.js";
import { authRoutes } from "./routes/auth.js";
import { healthRoutes } from "./routes/health.js";

export async function buildApp() {
  const app = Fastify({ logger: env.NODE_ENV !== "test" });

  // Allow JSON requests with an empty body (e.g. logout); reject malformed JSON with 400.
  app.removeContentTypeParser("application/json");
  app.addContentTypeParser("application/json", { parseAs: "string" }, (_req, body, done) => {
    if (!body) return done(null, {});
    try {
      done(null, JSON.parse(body as string));
    } catch {
      done(Object.assign(new Error("Invalid JSON body."), { statusCode: 400 }), undefined);
    }
  });

  await app.register(helmet);
  await app.register(cors, { origin: env.FRONTEND_ORIGIN, credentials: true });
  await app.register(cookie);
  await app.register(rateLimit, { max: 120, timeWindow: "1 minute" });

  // Browsers always send Origin on cross-site writes. Reject any that is not our website.
  app.addHook("onRequest", async (req, reply) => {
    const writes = ["POST", "PUT", "PATCH", "DELETE"];
    const origin = req.headers.origin;
    if (writes.includes(req.method) && origin && origin !== env.FRONTEND_ORIGIN) {
      return reply.code(403).send({ error: "forbidden_origin", message: "Request origin not allowed." });
    }
  });

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof ZodError) {
      return reply.code(400).send({
        error: "validation",
        message: err.issues[0]?.message ?? "Invalid input.",
        issues: err.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
      });
    }
    const status = (err as { statusCode?: number }).statusCode ?? 500;
    if (status >= 500) {
      app.log.error(err);
      return reply.code(500).send({ error: "internal", message: "Something went wrong." });
    }
    return reply.code(status).send({ error: "request_error", message: (err as Error).message });
  });

  await app.register(healthRoutes);
  await app.register(authRoutes);

  return app;
}
