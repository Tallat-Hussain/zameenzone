import { z } from "zod";
import {
  AREA_UNITS,
  LISTING_PURPOSES,
  MARLA_STANDARDS,
  OWNERSHIP_TYPES,
  POSSESSION_STATUSES,
  PROPERTY_CATEGORIES,
  PROPERTY_CONDITIONS,
  PROPERTY_SUBTYPES,
  RELATIONSHIP_TO_PROP,
} from "@/lib/constants";

export const CreateListingSchema = z.object({
  category: z.enum(PROPERTY_CATEGORIES),
  subType: z.enum(PROPERTY_SUBTYPES),
  purpose: z.enum(LISTING_PURPOSES),
  title: z.string().trim().min(5, "Title must be at least 5 characters").max(200),
  titleUr: z.string().trim().max(200).optional(),
  description: z.string().trim().min(20, "Description must be at least 20 characters").max(5000),
  descriptionUr: z.string().trim().max(5000).optional(),
  priceRupees: z.number().positive("Price must be positive"),
  negotiable: z.boolean().default(true),
  rentFrequency: z.enum(["MONTHLY", "YEARLY", "DAILY"]).optional(),
  areaValue: z.number().positive("Area must be positive"),
  areaUnit: z.enum(AREA_UNITS),
  marlaStandardSqFt: z
    .number()
    .refine((v) => (MARLA_STANDARDS as readonly number[]).includes(v), "Invalid marla standard")
    .default(225),
  coveredAreaSqFt: z.number().positive().optional(),
  frontageFt: z.number().positive().optional(),
  province: z.string().trim().min(2).max(80),
  district: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(80),
  locality: z.string().trim().min(2).max(120),
  phaseName: z.string().trim().max(80).optional(),
  blockName: z.string().trim().max(80).optional(),
  streetAddress: z.string().trim().max(200).optional(),
  societyId: z.string().optional(),
  plotId: z.string().optional(),
  latitude: z.number().min(23).max(37.5).optional(),
  longitude: z.number().min(60.5).max(78).optional(),
  bedrooms: z.number().int().min(0).max(50).default(0),
  bathrooms: z.number().int().min(0).max(50).default(0),
  furnished: z.boolean().default(false),
  kitchens: z.number().int().min(0).max(20).default(0),
  floors: z.number().int().min(1).max(100).default(1),
  constructionYear: z.number().int().min(1900).max(2035).optional(),
  condition: z.enum(PROPERTY_CONDITIONS).default("GOOD"),
  ownershipType: z.enum(OWNERSHIP_TYPES).default("FREEHOLD"),
  possessionStatus: z.enum(POSSESSION_STATUSES).default("READY"),
  amenities: z.array(z.string().trim().max(50)).default([]),
  utilities: z.array(z.string().trim().max(50)).default(["Electricity", "Water"]),
  relationshipToProp: z.enum(RELATIONSHIP_TO_PROP),
  authorityDeclared: z.boolean().refine((v) => v === true, "Relationship/authority declaration is required"),
  organizationId: z.string().optional(),
  scheduledPublishAt: z.string().datetime().optional(),
  submitImmediately: z.boolean().default(false),
});

export const UpdateListingSchema = z.object({
  title: z.string().trim().min(5).max(200).optional(),
  titleUr: z.string().trim().max(200).optional(),
  description: z.string().trim().min(20).max(5000).optional(),
  descriptionUr: z.string().trim().max(5000).optional(),
  priceRupees: z.number().positive().optional(),
  negotiable: z.boolean().optional(),
  purpose: z.enum(LISTING_PURPOSES).optional(),
  areaValue: z.number().positive().optional(),
  areaUnit: z.enum(AREA_UNITS).optional(),
  marlaStandardSqFt: z
    .number()
    .refine((v) => (MARLA_STANDARDS as readonly number[]).includes(v))
    .optional(),
  bedrooms: z.number().int().min(0).max(50).optional(),
  bathrooms: z.number().int().min(0).max(50).optional(),
  furnished: z.boolean().optional(),
  city: z.string().trim().min(2).max(80).optional(),
  locality: z.string().trim().min(2).max(120).optional(),
  phaseName: z.string().trim().max(80).optional(),
  blockName: z.string().trim().max(80).optional(),
  societyId: z.string().nullable().optional(),
  amenities: z.array(z.string()).optional(),
  changeNote: z.string().trim().max(200).optional(),
});

export const ModerateListingSchema = z.object({
  decision: z.enum(["APPROVE", "REJECT", "SUSPEND"]),
  reason: z.string().trim().max(500).optional(),
});
