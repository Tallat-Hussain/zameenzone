import { getEnv } from "@/lib/env";
import { hmacSha256Hex, timingSafeEqualHex } from "@/lib/crypto";
import { PaymentGateway, PaymentInitRequest } from "../interfaces";

export class SandboxPaymentGateway implements PaymentGateway {
  async initiatePayment(req: PaymentInitRequest) {
    const gatewayRef = `SBX-${req.gateway}-${req.invoiceNumber}-${Date.now()}`;
    const checkoutUrl = `/checkout/sandbox?invoiceId=${encodeURIComponent(req.invoiceId)}&ref=${encodeURIComponent(gatewayRef)}`;
    return { gatewayRef, checkoutUrl };
  }

  signWebhookPayload(rawBody: string): string {
    return hmacSha256Hex(rawBody, getEnv().PAYMENT_WEBHOOK_SECRET);
  }

  verifyWebhookSignature(rawBody: string, signature: string): boolean {
    if (!signature) return false;
    const expected = this.signWebhookPayload(rawBody);
    return timingSafeEqualHex(expected, signature);
  }
}
