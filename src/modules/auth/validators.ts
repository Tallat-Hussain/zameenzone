import { z } from "zod";

export const StrongPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128)
  .regex(/[A-Z]/, "Must include an uppercase letter")
  .regex(/[0-9]/, "Must include a digit");

export const RegisterSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().toLowerCase(),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9]{10,15}$/, "Enter a valid phone number (e.g. +923001234567)")
    .optional(),
  password: StrongPasswordSchema,
  role: z.enum(["CUSTOMER", "AGENT", "AGENCY_OWNER", "DEVELOPER", "SOCIETY_REP"]).default("CUSTOMER"),
  organizationName: z.string().trim().min(2).max(120).optional(),
  city: z.string().trim().max(80).optional(),
  acceptedTerms: z.boolean().refine((v) => v === true, "You must accept terms & privacy notice"),
});

export const VerifyOtpSchema = z.object({
  target: z.string().trim().min(3),
  purpose: z.enum(["REGISTER_EMAIL", "REGISTER_PHONE", "PASSWORD_RESET", "ACCOUNT_RECOVERY"]),
  code: z.string().trim().regex(/^\d{6}$/, "OTP must be 6 digits"),
});

export const ResendOtpSchema = z.object({
  target: z.string().trim().min(3),
  purpose: z.enum(["REGISTER_EMAIL", "REGISTER_PHONE", "PASSWORD_RESET", "ACCOUNT_RECOVERY"]).default("REGISTER_EMAIL"),
});

export const LoginSchema = z.object({
  identifier: z.string().trim().min(3), // email or phone
  password: z.string().min(1),
  totpCode: z.string().trim().optional(),
});

export const PasswordResetRequestSchema = z.object({
  target: z.string().trim().min(3),
});

export const PasswordResetConfirmSchema = z.object({
  target: z.string().trim().min(3),
  code: z.string().trim().regex(/^\d{6}$/),
  newPassword: StrongPasswordSchema,
});

export const SetPasswordFromTokenSchema = z.object({
  token: z.string().trim().min(20),
  newPassword: StrongPasswordSchema,
});

export const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: StrongPasswordSchema,
});

export const MfaActionSchema = z.object({
  action: z.enum(["INIT_SETUP", "CONFIRM_ENABLE", "DISABLE", "STEP_UP"]),
  code: z.string().trim().optional(),
});
