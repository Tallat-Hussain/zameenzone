import { Role, STAFF_ROLES } from "./constants";
import { getEnv } from "./env";

export interface AuthContextUser {
  id: string;
  email: string;
  status: string;
  roles: Array<{ role: Role; organizationId: string | null }>;
  mfaEnabled: boolean;
  mfaVerified: boolean;
  verificationLevel: number;
}

export type AuthAction =
  | "listing:create"
  | "listing:read"
  | "listing:update"
  | "listing:submit"
  | "listing:moderate"
  | "listing:archive"
  | "listing:delete"
  | "org:manage"
  | "org:crm_read"
  | "org:crm_write"
  | "org:finance_read"
  | "document:read_private"
  | "document:upload"
  | "verification:review"
  | "verification:revoke"
  | "finance:payment_init"
  | "finance:refund"
  | "finance:report_read"
  | "project:manage"
  | "project:reserve_unit"
  | "society:manage"
  | "tenancy:manage"
  | "cms:manage"
  | "support:manage"
  | "admin:config_manage"
  | "admin:role_grant"
  | "admin:audit_read"
  | "admin:health_read"
  | "admin:user_suspend"
  | "privacy:export_self"
  | "privacy:delete_self"
  | "privacy:legal_hold";

export interface AuthResource {
  ownerId?: string | null;
  authorId?: string | null;
  organizationId?: string | null;
  assignedOfficerId?: string | null;
  requesterId?: string | null;
  status?: string;
  isPublic?: boolean;
}

function hasRole(user: AuthContextUser, ...targetRoles: Role[]): boolean {
  return user.roles.some((r) => targetRoles.includes(r.role));
}

function belongsToOrg(user: AuthContextUser, organizationId?: string | null): boolean {
  if (!organizationId) return false;
  return user.roles.some((r) => r.organizationId === organizationId);
}

export function isStaffUser(user: AuthContextUser): boolean {
  return user.roles.some((r) => STAFF_ROLES.includes(r.role));
}

export function staffMfaSatisfied(user: AuthContextUser): boolean {
  if (!isStaffUser(user)) return true;
  const env = getEnv();
  if (env.DEV_SKIP_STAFF_MFA && env.NODE_ENV !== "production") {
    return true;
  }
  return user.mfaEnabled && user.mfaVerified;
}

/**
 * Central authorization policy combining RBAC, ABAC, MFA enforcement, and organization scoping.
 * Enforces SRS §30 matrix (including super-admin restrictions on private documents & raw finance).
 */
export function can(
  user: AuthContextUser | null | undefined,
  action: AuthAction,
  resource: AuthResource = {},
): boolean {
  // Public listing read
  if (action === "listing:read" && resource.isPublic) {
    return true;
  }

  if (!user || user.status !== "ACTIVE") {
    return false;
  }

  // Staff accounts must satisfy MFA before any privileged/staff action (TC-019, SEC-002)
  if (isStaffUser(user) && !staffMfaSatisfied(user)) {
    return false;
  }

  const isOwner =
    (resource.ownerId !== undefined && resource.ownerId === user.id) ||
    (resource.authorId !== undefined && resource.authorId === user.id) ||
    (resource.requesterId !== undefined && resource.requesterId === user.id);

  const inSameOrg = belongsToOrg(user, resource.organizationId);

  switch (action) {
    case "listing:create":
      return hasRole(user, "CUSTOMER", "AGENT", "AGENCY_OWNER", "DEVELOPER", "ADMIN");

    case "listing:read":
      if (resource.isPublic) return true;
      if (isOwner || inSameOrg) return true;
      return hasRole(user, "VERIFIER", "COMPLIANCE", "SUPPORT", "ADMIN");

    case "listing:update":
    case "listing:submit":
    case "listing:archive":
    case "listing:delete":
      if (isOwner) return true;
      if (resource.organizationId && inSameOrg && hasRole(user, "AGENCY_OWNER", "AGENT", "DEVELOPER")) {
        return true;
      }
      return false;

    case "listing:moderate":
      // BR-011: Cannot self-approve own listing
      if (resource.authorId && resource.authorId === user.id) {
        return false;
      }
      return hasRole(user, "VERIFIER", "ADMIN", "COMPLIANCE");

    case "org:manage":
      return (
        hasRole(user, "AGENCY_OWNER", "DEVELOPER", "SOCIETY_REP") &&
        (!resource.organizationId || inSameOrg)
      ) || hasRole(user, "ADMIN");

    case "org:crm_read":
    case "org:crm_write":
      // TC-010: Strict cross-organization isolation for CRM data
      if (!resource.organizationId) return false;
      return inSameOrg && hasRole(user, "AGENCY_OWNER", "AGENT");

    case "org:finance_read":
      if (resource.organizationId && inSameOrg && hasRole(user, "AGENCY_OWNER", "DEVELOPER")) {
        return true;
      }
      return hasRole(user, "FINANCE");

    case "document:upload":
      return isOwner || inSameOrg || hasRole(user, "CUSTOMER", "AGENT", "AGENCY_OWNER", "DEVELOPER", "SOCIETY_REP");

    case "document:read_private":
      // SRS §30 matrix: Super admins do NOT automatically see private documents.
      // Only owner, authorized org member, assigned verifier, or compliance officer.
      if (isOwner) return true;
      if (resource.organizationId && inSameOrg && hasRole(user, "AGENCY_OWNER")) return true;
      if (hasRole(user, "VERIFIER") && resource.assignedOfficerId === user.id) return true;
      if (hasRole(user, "COMPLIANCE")) return true;
      return false;

    case "verification:review":
      return hasRole(user, "VERIFIER", "COMPLIANCE") &&
        (!resource.assignedOfficerId || resource.assignedOfficerId === user.id || hasRole(user, "COMPLIANCE"));

    case "verification:revoke":
      return hasRole(user, "VERIFIER", "COMPLIANCE", "ADMIN");

    case "finance:payment_init":
      return true; // Any authenticated active user initiating payment for own invoice

    case "finance:refund":
    case "finance:report_read":
      // SRS §30: Finance only (Admin restricted)
      return hasRole(user, "FINANCE");

    case "project:manage":
      if (resource.organizationId) {
        return inSameOrg && hasRole(user, "DEVELOPER");
      }
      return hasRole(user, "DEVELOPER");

    case "project:reserve_unit":
      return true;

    case "society:manage":
      if (resource.organizationId) {
        return inSameOrg && hasRole(user, "SOCIETY_REP");
      }
      return hasRole(user, "SOCIETY_REP", "ADMIN");

    case "tenancy:manage":
      return isOwner || hasRole(user, "CUSTOMER", "AGENCY_OWNER", "AGENT");

    case "cms:manage":
      return hasRole(user, "CMS_EDITOR", "ADMIN");

    case "support:manage":
      return hasRole(user, "SUPPORT", "COMPLIANCE", "ADMIN");

    case "admin:config_manage":
    case "admin:role_grant":
    case "admin:health_read":
    case "admin:user_suspend":
      return hasRole(user, "ADMIN", "COMPLIANCE");

    case "admin:audit_read":
      return hasRole(user, "ADMIN", "AUDITOR", "COMPLIANCE");

    case "privacy:export_self":
    case "privacy:delete_self":
      return isOwner || !resource.ownerId;

    case "privacy:legal_hold":
      return hasRole(user, "COMPLIANCE", "ADMIN");
  }
}
