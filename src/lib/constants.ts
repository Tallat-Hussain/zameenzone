import { z } from "zod";

export const ROLES = [
  "CUSTOMER",
  "AGENT",
  "AGENCY_OWNER",
  "DEVELOPER",
  "SOCIETY_REP",
  "VERIFIER",
  "FINANCE",
  "SUPPORT",
  "CMS_EDITOR",
  "COMPLIANCE",
  "AUDITOR",
  "ADMIN",
] as const;
export type Role = (typeof ROLES)[number];
export const RoleSchema = z.enum(ROLES);

export const STAFF_ROLES: readonly Role[] = [
  "VERIFIER",
  "FINANCE",
  "SUPPORT",
  "CMS_EDITOR",
  "COMPLIANCE",
  "AUDITOR",
  "ADMIN",
];

export const PROPERTY_CATEGORIES = [
  "RESIDENTIAL",
  "COMMERCIAL",
  "LAND",
  "INDUSTRIAL",
  "SPECIAL_PURPOSE",
] as const;
export type PropertyCategory = (typeof PROPERTY_CATEGORIES)[number];

export const PROPERTY_SUBTYPES = [
  "HOUSE",
  "FLAT",
  "APARTMENT",
  "PENTHOUSE",
  "PORTION",
  "FARMHOUSE",
  "ROOM",
  "OFFICE",
  "SHOP",
  "PLAZA",
  "SHOWROOM",
  "COMMERCIAL_FLOOR",
  "COMMERCIAL_BUILDING",
  "RESIDENTIAL_PLOT",
  "COMMERCIAL_PLOT",
  "AGRICULTURAL_LAND",
  "INDUSTRIAL_PLOT",
  "FACTORY",
  "WAREHOUSE",
  "MANUFACTURING_UNIT",
  "HOTEL",
  "HOSPITAL",
  "EDUCATIONAL_BUILDING",
  "HOSTEL",
  "GUESTHOUSE",
] as const;
export type PropertySubType = (typeof PROPERTY_SUBTYPES)[number];

export const LISTING_PURPOSES = [
  "SALE",
  "RENT",
  "LEASE",
  "NEW_PROJECT",
  "INSTALLMENTS",
  "SHORT_TERM_RENTAL",
  "WANTED",
  "EXCHANGE",
  "AUCTION",
  "PLOT_FILE",
] as const;
export type ListingPurpose = (typeof LISTING_PURPOSES)[number];

export const AREA_UNITS = [
  "SQFT",
  "SQYD",
  "SQM",
  "MARLA",
  "KANAL",
  "ACRE",
  "HECTARE",
] as const;
export type AreaUnit = (typeof AREA_UNITS)[number];

export const MARLA_STANDARDS = [225, 250, 272.25] as const;
export type MarlaStandard = (typeof MARLA_STANDARDS)[number];

export const LISTING_STATES = [
  "DRAFT",
  "SUBMITTED",
  "UNDER_REVIEW",
  "PUBLISHED",
  "REJECTED",
  "SOLD_RENTED",
  "EXPIRED",
  "WITHDRAWN",
  "SUSPENDED",
  "ARCHIVED",
] as const;
export type ListingState = (typeof LISTING_STATES)[number];

export const VERIFICATION_STATES = [
  "REQUESTED",
  "SUBMITTED",
  "RISK_CHECK",
  "OFFICER_REVIEW",
  "ADDITIONAL_EVIDENCE",
  "AUTHORITY_CONFIRMATION",
  "APPROVED_BADGE",
  "REJECTED",
  "APPEALED",
  "EXPIRED",
  "REVOKED",
] as const;
export type VerificationState = (typeof VERIFICATION_STATES)[number];

export const BADGE_LEVELS = [
  "CONTACT_AUTH",
  "IDENTITY_VERIFIED",
  "BUSINESS_VERIFIED",
  "DOCUMENT_REVIEWED",
  "LOCATION_VERIFIED",
  "PHYSICALLY_INSPECTED",
  "AUTHORITY_CONFIRMED",
] as const;
export type BadgeLevel = (typeof BADGE_LEVELS)[number];

export const LEAD_STAGES = [
  "NEW",
  "CONTACTED",
  "QUALIFIED",
  "FOLLOW_UP",
  "VISIT",
  "NEGOTIATION",
  "WON",
  "LOST",
] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];

export const UNIT_STATES = [
  "AVAILABLE",
  "RESERVED",
  "SOLD",
  "UNAVAILABLE",
] as const;
export type UnitState = (typeof UNIT_STATES)[number];

export const RELATIONSHIP_TO_PROP = [
  "OWNER",
  "AUTHORIZED_AGENT",
  "DEVELOPER",
  "FAMILY_MEMBER",
] as const;

export const PROPERTY_CONDITIONS = [
  "BRAND_NEW",
  "EXCELLENT",
  "GOOD",
  "RENOVATION_NEEDED",
  "UNDER_CONSTRUCTION",
] as const;

export const OWNERSHIP_TYPES = [
  "FREEHOLD",
  "LEASEHOLD",
  "ALLOTMENT",
  "POWER_OF_ATTORNEY",
] as const;

export const POSSESSION_STATUSES = [
  "READY",
  "UNDER_CONSTRUCTION",
  "ON_INSTALLMENTS",
] as const;
