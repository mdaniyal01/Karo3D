import type { FastifyReply, FastifyRequest } from "fastify";
import type { getSessionUser } from "./session.js";

export type SessionUser = NonNullable<Awaited<ReturnType<typeof getSessionUser>>>;

declare module "fastify" {
  interface FastifyRequest {
    user: SessionUser | null;
  }
}

export async function requireUser(req: FastifyRequest, reply: FastifyReply) {
  if (!req.user) return reply.code(401).send({ error: "unauthenticated", message: "Sign in to continue." });
}

export async function requireAdmin(req: FastifyRequest, reply: FastifyReply) {
  if (!req.user) return reply.code(401).send({ error: "unauthenticated", message: "Sign in to continue." });
  if (req.user.role !== "admin") return reply.code(403).send({ error: "forbidden", message: "Admin access required." });
}
