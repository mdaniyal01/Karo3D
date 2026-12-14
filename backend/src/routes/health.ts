import type { FastifyInstance } from "fastify";
import { sql } from "../db/client.js";

export async function healthRoutes(app: FastifyInstance) {
  app.get("/health", async () => ({ status: "ok" }));

  app.get("/health/db", async (_req, reply) => {
    try {
      await sql`select 1`;
      return { status: "ok" };
    } catch (err) {
      app.log.error(err);
      return reply.code(503).send({ status: "error", message: "Database unreachable" });
    }
  });
}
