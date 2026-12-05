import { describe, it, expect } from "vitest";
import { can, AuthContextUser } from "@/lib/authz";

const customer: AuthContextUser = {
  id: "cust-1",
  email: "c1@example.com",
  status: "ACTIVE",
  roles: [{ role: "CUSTOMER", organizationId: null }],
  mfaEnabled: false,
  mfaVerified: false,
  verificationLevel: 2,
};

const agentOrgA: AuthContextUser = {
  id: "agent-a",
  email: "aa@example.com",
  status: "ACTIVE",
  roles: [{ role: "AGENT", organizationId: "org-a" }],
  mfaEnabled: false,
  mfaVerified: false,
  verificationLevel: 3,
};

const adminWithMfa: AuthContextUser = {
  id: "admin-1",
  email: "admin@example.com",
  status: "ACTIVE",
  roles: [{ role: "ADMIN", organizationId: null }],
  mfaEnabled: true,
  mfaVerified: true,
  verificationLevel: 5,
};

const verifierNoMfa: AuthContextUser = {
  id: "ver-1",
  email: "v@example.com",
  status: "ACTIVE",
  roles: [{ role: "VERIFIER", organizationId: null }],
  mfaEnabled: false,
  mfaVerified: false,
  verificationLevel: 5,
};

describe("Central authorization policy can()", () => {
  it("enforces object ownership on listing updates (TC-005)", () => {
    expect(can(customer, "listing:update", { authorId: "cust-1" })).toBe(true);
    expect(can(customer, "listing:update", { authorId: "other-user" })).toBe(false);
  });

  it("enforces strict cross-organization isolation (TC-010)", () => {
    expect(can(agentOrgA, "org:crm_read", { organizationId: "org-a" })).toBe(true);
    expect(can(agentOrgA, "org:crm_read", { organizationId: "org-b" })).toBe(false);
  });

  it("denies staff actions without MFA (TC-019)", () => {
    expect(can(verifierNoMfa, "verification:review", { assignedOfficerId: "ver-1" })).toBe(false);
    expect(can(verifierNoMfa, "listing:moderate", { authorId: "cust-1" })).toBe(false);
  });

  it("restricts super-admin from private documents and raw finance refunds (SRS §30)", () => {
    expect(can(adminWithMfa, "admin:config_manage")).toBe(true);
    expect(can(adminWithMfa, "document:read_private", { ownerId: "cust-1" })).toBe(false);
    expect(can(adminWithMfa, "finance:refund")).toBe(false);
  });
});
