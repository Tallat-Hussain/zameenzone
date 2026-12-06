import nodemailer from "nodemailer";
import { AppError } from "@/lib/api-response";
import { getEnv } from "@/lib/env";
import { EmailMessage, EmailSender } from "../interfaces";
import { LocalOutboxEmailSender } from "../local/outbox";

export class ProductionEmailSender implements EmailSender {
  private readonly devOutbox = new LocalOutboxEmailSender();

  async send(msg: EmailMessage): Promise<{ messageId: string }> {
    const env = getEnv();

    // 1. Resend HTTPS API
    if (env.RESEND_API_KEY) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: env.EMAIL_FROM,
          to: [msg.to],
          subject: msg.subject,
          text: msg.text,
        }),
      });
      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        throw new AppError(
          "EMAIL_DELIVERY_FAILED",
          `Resend delivery failed (${res.status}): ${errBody.slice(0, 200)}`,
          502,
        );
      }
      const data = (await res.json()) as { id?: string };
      return { messageId: data.id ?? `resend-${Date.now()}` };
    }

    // 2. SMTP via Nodemailer
    if (env.SMTP_HOST) {
      const transporter = nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE,
        auth: env.SMTP_USER
          ? { user: env.SMTP_USER, pass: env.SMTP_PASS }
          : undefined,
      });

      const info = await transporter.sendMail({
        from: env.EMAIL_FROM,
        to: msg.to,
        subject: msg.subject,
        text: msg.text,
      });
      return { messageId: info.messageId || `smtp-${Date.now()}` };
    }

    // 3. Development outbox only when explicitly enabled in development
    if (env.NODE_ENV === "development" && env.ENABLE_DEV_OUTBOX) {
      return this.devOutbox.send(msg);
    }

    // 4. Test mode: store in OutboxMessage without throwing if test harness reads it, or fail closed in prod
    if (env.NODE_ENV === "test") {
      return this.devOutbox.send(msg);
    }

    // Fail closed in production when no email provider is configured
    throw new AppError(
      "EMAIL_PROVIDER_UNCONFIGURED",
      "Email delivery provider is not configured. Set RESEND_API_KEY or SMTP_HOST.",
      503,
    );
  }
}
