import { db } from "@/lib/db";
import { EmailMessage, EmailSender, SmsMessage, SmsSender } from "../interfaces";

export class LocalOutboxEmailSender implements EmailSender {
  async send(msg: EmailMessage): Promise<{ messageId: string }> {
    const row = await db.outboxMessage.create({
      data: {
        channel: "EMAIL",
        recipient: msg.to,
        subject: msg.subject,
        body: msg.text,
        metaJson: msg.meta ? JSON.stringify(msg.meta) : null,
      },
    });
    return { messageId: row.id };
  }
}

export class LocalOutboxSmsSender implements SmsSender {
  async send(msg: SmsMessage): Promise<{ messageId: string }> {
    const row = await db.outboxMessage.create({
      data: {
        channel: msg.channel ?? "SMS",
        recipient: msg.to,
        subject: null,
        body: msg.body,
        metaJson: msg.meta ? JSON.stringify(msg.meta) : null,
      },
    });
    return { messageId: row.id };
  }
}
