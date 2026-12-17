import { env } from "../config/env.js";

export type Mail = { to: string; subject: string; text: string };
/** In tests, sent mail is kept here so it can be inspected. */
export const outbox: Mail[] = [];

/**
 * Sends email through Resend (https://resend.com) when RESEND_API_KEY and MAIL_FROM are set.
 * Without them nothing is sent; the caller should offer another way (admins can create a reset link by hand).
 */
export async function sendMail(mail: Mail): Promise<boolean> {
  if (env.NODE_ENV === "test") { outbox.push(mail); return true; }
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from: env.MAIL_FROM, to: mail.to, subject: mail.subject, text: mail.text }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
