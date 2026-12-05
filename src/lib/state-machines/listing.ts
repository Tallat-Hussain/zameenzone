import { ListingState } from "../constants";
import { AppError } from "../api-response";

/**
 * Listing Lifecycle State Machine (SRS Appendix A, Figure 2)
 */
const ALLOWED_LISTING_TRANSITIONS: Record<ListingState, readonly ListingState[]> = {
  DRAFT: ["SUBMITTED"],
  SUBMITTED: ["UNDER_REVIEW"],
  UNDER_REVIEW: ["PUBLISHED", "REJECTED"],
  REJECTED: ["DRAFT"],
  PUBLISHED: ["SOLD_RENTED", "EXPIRED", "WITHDRAWN", "SUSPENDED"],
  SOLD_RENTED: ["ARCHIVED"],
  EXPIRED: ["ARCHIVED", "SUBMITTED"], // SUBMITTED only via renewal flow (FR-LST-014)
  WITHDRAWN: ["ARCHIVED"],
  SUSPENDED: ["ARCHIVED"],
  ARCHIVED: [],
};

export function assertValidListingTransition(
  from: ListingState,
  to: ListingState,
  context: {
    actorId: string;
    authorId: string;
    isRenewal?: boolean;
    hasMandatoryFields?: boolean;
  },
): void {
  const allowed = ALLOWED_LISTING_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new AppError(
      "INVALID_STATE_TRANSITION",
      `Invalid listing transition from ${from} to ${to}`,
      409,
      { from, to },
    );
  }

  if (from === "EXPIRED" && to === "SUBMITTED" && !context.isRenewal) {
    throw new AppError(
      "INVALID_STATE_TRANSITION",
      "Expired listings can only re-enter SUBMITTED via the renewal workflow",
      409,
    );
  }

  if (to === "SUBMITTED" && context.hasMandatoryFields === false) {
    throw new AppError(
      "INCOMPLETE_LISTING",
      "Mandatory listing fields, positive price, positive area, and authority declaration are required",
      400,
    );
  }

  // BR-006 & BR-011: Cannot approve/publish or reject own listing
  if (from === "UNDER_REVIEW" && (to === "PUBLISHED" || to === "REJECTED")) {
    if (context.actorId === context.authorId) {
      throw new AppError(
        "SELF_APPROVAL_FORBIDDEN",
        "A listing cannot be reviewed or published by its own author",
        403,
      );
    }
  }
}

export function canTransitionListing(from: ListingState, to: ListingState): boolean {
  return (ALLOWED_LISTING_TRANSITIONS[from] ?? []).includes(to);
}
