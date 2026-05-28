import { z } from "zod";

// Validators are deliberately strict at the trust boundary. Anything we
// accept here flows into Prisma/Argon2/JWT — narrow it now or pay later.

export const EmailSchema = z.string().trim().toLowerCase().email().max(254);
export const PasswordSchema = z.string().min(1).max(256);
// Stronger policy is applied separately by PasswordService.assertStrong;
// here we just bound the size so we don't pass 10MB strings to argon2.

export const SignupSchema = z.object({
  email: EmailSchema,
  password: PasswordSchema,
  name: z.string().trim().min(1).max(120).optional(),
});

export const LoginSchema = z.object({
  email: EmailSchema,
  password: PasswordSchema,
});

export const ForgotSchema = z.object({
  email: EmailSchema,
});

export const ResetSchema = z.object({
  token: z.string().min(20).max(512),
  newPassword: PasswordSchema,
});

export const VerifyEmailSchema = z.object({
  token: z.string().min(20).max(512),
});

export const ResendVerifySchema = z.object({
  email: EmailSchema,
});

export const ChangePasswordSchema = z.object({
  currentPassword: PasswordSchema,
  newPassword: PasswordSchema,
});

export const RevokeSessionSchema = z.object({
  sessionId: z.string().min(1).max(128),
});
