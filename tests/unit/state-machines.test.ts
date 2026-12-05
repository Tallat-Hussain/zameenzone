import { describe, it, expect } from "vitest";
import { assertValidListingTransition } from "@/lib/state-machines/listing";
import { assertValidVerificationTransition } from "@/lib/state-machines/verification";
import { assertValidLeadTransition } from "@/lib/state-machines/lead";

describe("State machines (SRS Appendix A)", () => {
  it("prevents invalid listing transitions and self-approval (BR-006, BR-011)", () => {
    expect(() =>
      assertValidListingTransition("DRAFT", "PUBLISHED", { actorId: "u1", authorId: "u2" }),
    ).toThrow();

    expect(() =>
      assertValidListingTransition("UNDER_REVIEW", "PUBLISHED", { actorId: "u1", authorId: "u1" }),
    ).toThrow(/own author/);

    expect(() =>
      assertValidListingTransition("UNDER_REVIEW", "PUBLISHED", { actorId: "verifier1", authorId: "u1" }),
    ).not.toThrow();

    expect(() =>
      assertValidListingTransition("EXPIRED", "PUBLISHED", { actorId: "verifier1", authorId: "u1" }),
    ).toThrow();

    expect(() =>
      assertValidListingTransition("EXPIRED", "SUBMITTED", {
        actorId: "u1",
        authorId: "u1",
        isRenewal: true,
      }),
    ).not.toThrow();
  });

  it("enforces verification workflow and rejects badge on integration failure (BR-023)", () => {
    expect(() =>
      assertValidVerificationTransition("REQUESTED", "APPROVED_BADGE", { hasEvidence: true }),
    ).toThrow();

    expect(() =>
      assertValidVerificationTransition("AUTHORITY_CONFIRMATION", "APPROVED_BADGE", {
        hasEvidence: true,
        integrationHealthy: false,
      }),
    ).toThrow();

    expect(() =>
      assertValidVerificationTransition("AUTHORITY_CONFIRMATION", "APPROVED_BADGE", {
        hasEvidence: true,
        integrationHealthy: true,
      }),
    ).not.toThrow();
  });

  it("enforces lead lifecycle transitions", () => {
    expect(() => assertValidLeadTransition("NEW", "WON")).toThrow();
    expect(() => assertValidLeadTransition("NEW", "CONTACTED")).not.toThrow();
    expect(() => assertValidLeadTransition("CONTACTED", "LOST", "")).toThrow();
    expect(() => assertValidLeadTransition("CONTACTED", "LOST", "Budget mismatch")).not.toThrow();
  });
});
