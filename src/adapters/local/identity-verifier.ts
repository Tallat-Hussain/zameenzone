import { IdentityCheckResult, IdentityVerifier } from "../interfaces";

/**
 * Sandbox Identity Verifier (NADRA / SECP / FBR are OUT OF SCOPE for live integration).
 * Explicitly reports healthy: false / verified: false when simulating unavailable government APIs,
 * ensuring BR-023 (integration failure never produces a verified badge).
 */
export class SandboxIdentityVerifier implements IdentityVerifier {
  async verifyCnic(cnic: string, fullName: string): Promise<IdentityCheckResult> {
    const clean = cnic.replace(/[^0-9]/g, "");
    if (clean.length !== 13 || !fullName.trim()) {
      return {
        provider: "NADRA_SANDBOX",
        healthy: true,
        verified: false,
        reason: "Invalid CNIC format (expected 13 digits); requires manual officer verification",
      };
    }
    // Never auto-certify legal identity without live NADRA agreement; officer review required
    return {
      provider: "NADRA_SANDBOX_MANUAL_QUEUE",
      healthy: true,
      verified: false,
      reason: "Live NADRA API not connected — routed to manual Verification Officer review",
    };
  }

  async verifyBusiness(ntnOrSecp: string, businessName: string): Promise<IdentityCheckResult> {
    if (!ntnOrSecp.trim() || !businessName.trim()) {
      return {
        provider: "SECP_FBR_SANDBOX",
        healthy: true,
        verified: false,
        reason: "Missing NTN/SECP registration number",
      };
    }
    return {
      provider: "SECP_FBR_SANDBOX_MANUAL_QUEUE",
      healthy: true,
      verified: false,
      reason: "Live FBR/SECP API not connected — routed to manual Verification Officer review",
    };
  }
}
