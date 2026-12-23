/** Zod validation schemas for auth. */
import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().min(1, "Email is required").email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

export const registerSchema = z
  .object({
    email: z.string().min(1, "Email is required").email("Enter a valid email"),
    fullName: z.string().min(1, "Name is required").max(120),
    password: z.string().min(8, "Password must be at least 8 characters").max(100),
    confirmPassword: z.string().min(1, "Please confirm your password"),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

export type LoginFormData = z.infer<typeof loginSchema>;
export type RegisterFormData = z.infer<typeof registerSchema>;

export const profileSchema = z.object({
  fullName: z.string().min(1, "Name is required").max(120),
  description: z.string().max(500, "Max 500 characters").optional(),
  jobTitle: z.string().max(120).optional(),
  location: z.string().max(120).optional(),
  phoneNumber: z
    .string()
    .regex(/^$|^[+0-9 ()-]{5,30}$/, "Enter a valid phone number")
    .optional(),
  website: z
    .string()
    .regex(/^$|^https?:\/\/\S+$/, "Start with http:// or https://")
    .max(255)
    .optional(),
  birthDate: z.string().optional(),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: z.string().min(8, "Password must be at least 8 characters").max(100),
    confirmPassword: z.string().min(1, "Please confirm the new password"),
  })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match" })
  .refine((v) => v.newPassword !== v.currentPassword, { path: ["newPassword"], message: "Choose a different password" });

/** Google-only accounts set their first password without a current one. */
export const setPasswordSchema = z
  .object({
    newPassword: z.string().min(8, "Password must be at least 8 characters").max(100),
    confirmPassword: z.string().min(1, "Please confirm the new password"),
  })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match" });

export type ProfileFormData = z.infer<typeof profileSchema>;
export type ChangePasswordFormData = z.infer<typeof changePasswordSchema>;
