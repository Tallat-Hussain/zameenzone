import { LeadStage } from "../constants";
import { AppError } from "../api-response";

/**
 * Lead Lifecycle State Machine (SRS Appendix A, Figure 6 + documented LOST exits per DEC-006)
 */
const ALLOWED_LEAD_TRANSITIONS: Record<LeadStage, readonly LeadStage[]> = {
  NEW: ["CONTACTED"],
  CONTACTED: ["QUALIFIED", "LOST"],
  QUALIFIED: ["VISIT", "FOLLOW_UP", "LOST"],
  FOLLOW_UP: ["VISIT", "LOST"],
  VISIT: ["NEGOTIATION", "LOST"],
  NEGOTIATION: ["WON", "LOST"],
  WON: [],
  LOST: [],
};

export function assertValidLeadTransition(from: LeadStage, to: LeadStage, lostReason?: string): void {
  const allowed = ALLOWED_LEAD_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new AppError(
      "INVALID_STATE_TRANSITION",
      `Invalid lead transition from ${from} to ${to}`,
      409,
      { from, to },
    );
  }
  if (to === "LOST" && (!lostReason || lostReason.trim().length < 3)) {
    throw new AppError("LOST_REASON_REQUIRED", "A lost reason is required when closing a lead as LOST", 400);
  }
}
