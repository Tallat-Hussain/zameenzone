import { AppError } from "@/lib/api-response";
import { db } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { SmsMessage, SmsSender } from "../interfaces";
import { LocalOutboxSmsSender } from "../local/outbox";

export class ProductionSmsSender implements SmsSender {
  private readonly devOutbox = new LocalOutboxSmsSender();

  async send(msg: SmsMessage): Promise<{ messageId: string }> {
    const env = getEnv();
    const flag = await db.featureFlag
      .findUnique({ where: { key: "sms_otp_enabled" } })
      .catch(() => null);

    const smsEnabled = flag?.enabled ?? false;

    if ((env.NODE_ENV === "development" && env.ENABLE_DEV_OUTBOX) || env.NODE_ENV === "test") {
      return this.devOutbox.send(msg);
    }

    if (!smsEnabled) {
      throw new AppError(
        "SMS_CHANNEL_DISABLED",
        "SMS/WhatsApp verification is disabled until an SMS provider is configured. Use email verification.",
        503,
      );
    }

    throw new AppError(
      "SMS_PROVIDER_UNCONFIGURED",
      "No live SMS/WhatsApp gateway adapter is configured. Email verification is required.",
      503,
    );
  }
}
