/* Zod schemas for sign-in, register, profile and password forms. Messages are i18n keys (validation.*) translated where the error is shown. */
import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().min(1, "validation.emailRequired").email("validation.emailInvalid"),
  password: z.string().min(1, "validation.passwordRequired"),
});

export const registerSchema = z
  .object({
    email: z.string().min(1, "validation.emailRequired").email("validation.emailInvalid"),
    fullName: z.string().min(1, "validation.nameRequired").max(120, "validation.max120"),
    password: z.string().min(8, "validation.passwordMin").max(100, "validation.max100"),
    confirmPassword: z.string().min(1, "validation.passwordConfirm"),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "validation.passwordMismatch",
  });

export type LoginFormData = z.infer<typeof loginSchema>;
export type RegisterFormData = z.infer<typeof registerSchema>;

export const profileSchema = z.object({
  fullName: z.string().min(1, "validation.nameRequired").max(120, "validation.max120"),
  description: z.string().max(500, "validation.max500").optional(),
  jobTitle: z.string().max(120, "validation.max120").optional(),
  location: z.string().max(120, "validation.max120").optional(),
  phoneNumber: z
    .string()
    .regex(/^$|^[+0-9 ()-]{5,30}$/, "validation.phoneInvalid")
    .optional(),
  website: z
    .string()
    .regex(/^$|^https?:\/\/\S+$/, "validation.websiteInvalid")
    .max(255, "validation.max255")
    .optional(),
  birthDate: z.string().optional(),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "validation.currentPasswordRequired"),
    newPassword: z.string().min(8, "validation.passwordMin").max(100, "validation.max100"),
    confirmPassword: z.string().min(1, "validation.passwordConfirmNew"),
  })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ["confirmPassword"], message: "validation.passwordMismatch" })
  .refine((v) => v.newPassword !== v.currentPassword, { path: ["newPassword"], message: "validation.passwordDifferent" });

/** Google-only accounts set their first password without a current one. */
export const setPasswordSchema = z
  .object({
    newPassword: z.string().min(8, "validation.passwordMin").max(100, "validation.max100"),
    confirmPassword: z.string().min(1, "validation.passwordConfirmNew"),
  })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ["confirmPassword"], message: "validation.passwordMismatch" });

export type ProfileFormData = z.infer<typeof profileSchema>;
export type ChangePasswordFormData = z.infer<typeof changePasswordSchema>;
