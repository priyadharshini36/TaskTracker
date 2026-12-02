/** Optional email delivery. Does nothing (and never throws) when SMTP is not configured. */
import nodemailer, { type Transporter } from "nodemailer";

export function smtpConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return !!env.SMTP_HOST?.trim();
}

let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT) || 587;
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS ?? "" } : undefined,
    });
  }
  return transporter;
}

/** Best-effort send; resolves true when handed to the SMTP server. */
export async function sendEmail(to: string, subject: string, text: string): Promise<boolean> {
  if (!smtpConfigured()) return false;
  try {
    await getTransporter().sendMail({ from: process.env.SMTP_FROM || "tasks@example.com", to, subject, text });
    return true;
  } catch (err) {
    console.error("notification email failed", err);
    return false;
  }
}
