import nodemailer from "nodemailer";
import { AppError } from "@/lib/api-response";
import { getEnv, resolveEmailProviderConfig } from "@/lib/env";
import { logError, logInfo, logWarn } from "@/lib/logger";
import { EmailMessage, EmailSender } from "../interfaces";
import { LocalOutboxEmailSender } from "../local/outbox";

export class ProductionEmailSender implements EmailSender {
  private readonly devOutbox = new LocalOutboxEmailSender();

  async send(msg: EmailMessage): Promise<{ messageId: string }> {
    const env = getEnv();
    const resolved = resolveEmailProviderConfig(env);

    if (!resolved.ok) {
      logError("email.provider.unconfigured", new Error(resolved.message), {
        code: resolved.code,
        purpose: msg.meta?.purpose,
      });
      throw new AppError(resolved.code, resolved.message, 503);
    }

    if (resolved.mode === "outbox") {
      return this.devOutbox.send(msg);
    }

    if (resolved.mode === "resend") {
      if (resolved.isOnboardingSender) {
        logWarn("email.resend.onboarding_sender", {
          note: "onboarding@resend.dev only delivers to the Resend account owner; configure a verified domain in EMAIL_FROM for real users.",
        });
      }

      let res: Response;
      try {
        res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resolved.apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: resolved.from,
            to: [msg.to],
            subject: msg.subject,
            text: msg.text,
          }),
        });
      } catch (err) {
        logError("email.resend.network_error", err, {
          provider: "resend",
          purpose: msg.meta?.purpose,
        });
        throw new AppError(
          "EMAIL_DELIVERY_FAILED",
          "Could not reach the email delivery service. Please try again shortly.",
          502,
        );
      }

      const rawText = await res.text().catch(() => "");
      type ResendPayload = { id?: string; name?: string; message?: string; statusCode?: number };
      const parsed: ResendPayload | null = (() => {
        try {
          return rawText ? (JSON.parse(rawText) as ResendPayload) : null;
        } catch {
          return null;
        }
      })();

      if (!res.ok || !parsed?.id) {
        const providerCode = parsed?.name ?? `HTTP_${res.status}`;
        const providerMsg = parsed?.message ?? rawText.slice(0, 200) ?? "Resend API rejected message";
        logError("email.resend.rejected", new Error(providerMsg), {
          provider: "resend",
          status: res.status,
          providerErrorCode: providerCode,
          purpose: msg.meta?.purpose,
        });
        throw new AppError(
          "EMAIL_DELIVERY_FAILED",
          "Email delivery was rejected by the mail provider. Please verify configuration or try again later.",
          502,
        );
      }

      logInfo("email.resend.accepted", {
        provider: "resend",
        messageId: parsed.id,
        purpose: msg.meta?.purpose,
      });
      return { messageId: parsed.id };
    }

    // SMTP via Nodemailer
    const transporter = nodemailer.createTransport({
      host: resolved.host,
      port: resolved.port,
      secure: resolved.secure,
      auth: resolved.user ? { user: resolved.user, pass: resolved.pass } : undefined,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });

    try {
      const info = await transporter.sendMail({
        from: resolved.from,
        to: msg.to,
        subject: msg.subject,
        text: msg.text,
      });

      const accepted = Array.isArray(info.accepted) ? info.accepted : [];
      if (accepted.length === 0) {
        throw new Error(
          `SMTP server did not accept recipient (rejected: ${JSON.stringify(info.rejected ?? [])})`,
        );
      }

      const messageId = info.messageId || `smtp-${Date.now()}`;
      logInfo("email.smtp.accepted", {
        provider: "smtp",
        host: resolved.host,
        port: resolved.port,
        messageId,
        purpose: msg.meta?.purpose,
      });
      return { messageId };
    } catch (err) {
      const smtpErr = err as Error & { code?: string; responseCode?: number; command?: string };
      logError("email.smtp.failed", smtpErr, {
        provider: "smtp",
        host: resolved.host,
        port: resolved.port,
        providerErrorCode: smtpErr.code ?? (smtpErr.responseCode ? String(smtpErr.responseCode) : "SMTP_ERROR"),
        command: smtpErr.command,
        purpose: msg.meta?.purpose,
      });
      throw new AppError(
        "EMAIL_DELIVERY_FAILED",
        "Email delivery failed via SMTP. Please verify mail server settings or try again later.",
        502,
      );
    }
  }
}
