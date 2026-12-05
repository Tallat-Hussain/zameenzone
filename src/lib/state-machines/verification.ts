import { VerificationState } from "../constants";
import { AppError } from "../api-response";

/**
 * Verification Workflow State Machine (SRS Appendix A, Figure 5)
 */
const ALLOWED_VERIFICATION_TRANSITIONS: Record<VerificationState, readonly VerificationState[]> = {
  REQUESTED: ["SUBMITTED"],
  SUBMITTED: ["RISK_CHECK"],
  RISK_CHECK: ["OFFICER_REVIEW"],
  OFFICER_REVIEW: ["ADDITIONAL_EVIDENCE", "AUTHORITY_CONFIRMATION"],
  ADDITIONAL_EVIDENCE: ["SUBMITTED"],
  AUTHORITY_CONFIRMATION: ["APPROVED_BADGE", "REJECTED"],
  APPROVED_BADGE: ["EXPIRED", "REVOKED"],
  REJECTED: ["APPEALED"],
  APPEALED: ["OFFICER_REVIEW"],
  EXPIRED: ["REQUESTED"],
  REVOKED: [],
};

export function assertValidVerificationTransition(
  from: VerificationState,
  to: VerificationState,
  context: {
    hasEvidence?: boolean;
    integrationHealthy?: boolean;
  } = {},
): void {
  const allowed = ALLOWED_VERIFICATION_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new AppError(
      "INVALID_STATE_TRANSITION",
      `Invalid verification transition from ${from} to ${to}`,
      409,
      { from, to },
    );
  }

  if (to === "APPROVED_BADGE") {
    if (context.hasEvidence === false) {
      throw new AppError("EVIDENCE_REQUIRED", "Verified badge requires validated evidence", 400);
    }
    // BR-023: Integration failure must never yield a verified badge
    if (context.integrationHealthy === false) {
      throw new AppError(
        "VERIFICATION_INTEGRATION_FAILED",
        "External verification check did not confirm; badge cannot be granted",
        502,
      );
    }
  }
}
