import { and, eq, or, sql } from "drizzle-orm";
import { db } from "../db/client.js";
import { payments } from "../db/schema.js";

/** Production may start once a payment is confirmed, or cash on delivery is recorded. */
export async function hasPaymentCover(target: { orderId?: string; requestId?: string }): Promise<boolean> {
  const where = target.orderId ? eq(payments.orderId, target.orderId) : eq(payments.requestId, target.requestId!);
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(payments).where(and(where,
    or(eq(payments.status, "confirmed"), and(eq(payments.method, "cash_on_delivery"), eq(payments.status, "pending")))));
  return (row?.n ?? 0) > 0;
}
