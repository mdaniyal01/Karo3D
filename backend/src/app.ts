import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import multipart from "@fastify/multipart";
import rateLimit from "@fastify/rate-limit";
import Fastify from "fastify";
import { ZodError } from "zod";
import { env } from "./config/env.js";
import { HttpError } from "./lib/http.js";
import { getSessionUser } from "./lib/session.js";
import { adminRoutes } from "./routes/admin.js";
import { authRoutes } from "./routes/auth.js";
import { editorRoutes } from "./routes/editor.js";
import { modelRoutes } from "./routes/models.js";
import { notificationRoutes } from "./routes/notifications.js";
import { orderRoutes } from "./routes/orders.js";
import { uploadRoutes } from "./routes/uploads.js";
import { paymentRoutes } from "./routes/payments.js";
import { challengeRoutes } from "./routes/challenges.js";
import { manufacturingRoutes } from "./routes/manufacturing.js";
import { requestRoutes } from "./routes/requests.js";
import { socialRoutes } from "./routes/social.js";
import { healthRoutes } from "./routes/health.js";

export async function buildApp() {
  const app = Fastify({ logger: env.NODE_ENV !== "test", trustProxy: env.NODE_ENV === "production" });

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
  await app.register(cors, { origin: env.FRONTEND_ORIGINS, credentials: true, methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"] });
  await app.register(cookie);
  await app.register(multipart, { limits: { files: 1, fields: 20, fieldSize: 20_000 } });
  await app.register(rateLimit, { max: 600, timeWindow: "1 minute" });

  app.decorateRequest("user", null);
  app.addHook("onRequest", async (req) => {
    req.user = await getSessionUser(req);
  });

  // Browsers always send Origin on cross-site writes. Reject any that is not our website.
  app.addHook("onRequest", async (req, reply) => {
    const writes = ["POST", "PUT", "PATCH", "DELETE"];
    const origin = req.headers.origin;
    if (writes.includes(req.method) && origin && !env.FRONTEND_ORIGINS.includes(origin)) {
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
    if (err instanceof HttpError) {
      return reply.code(err.statusCode).send({ error: "request_error", message: err.message, field: err.field });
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
  await app.register(uploadRoutes);
  await app.register(editorRoutes);
  await app.register(modelRoutes);
  await app.register(socialRoutes);
  await app.register(requestRoutes);
  await app.register(orderRoutes);
  await app.register(paymentRoutes);
  await app.register(manufacturingRoutes);
  await app.register(challengeRoutes);
  await app.register(notificationRoutes);
  await app.register(adminRoutes);

  return app;
}
