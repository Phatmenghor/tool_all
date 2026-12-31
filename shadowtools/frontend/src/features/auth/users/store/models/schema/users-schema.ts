/* Zod schemas for users. Messages are i18n keys (validation.*) translated where the error is shown. */
import { z } from "zod";

/** Create user form schema. */
export const createUserSchema = z.object({
  email: z.string().min(1, "validation.emailRequired").email("validation.emailInvalid"),
  fullName: z.string().min(1, "validation.nameRequired").max(120, "validation.max120"),
  password: z
    .string()
    .min(8, "validation.passwordMin")
    .max(100, "validation.max100")
    .refine((v) => new TextEncoder().encode(v).length <= 72, "validation.passwordBytes"),
  role: z.string().min(1, "validation.roleRequired"),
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

/** Update user form schema. */
export const updateUserSchema = z.object({
  id: z.string().min(1),
  email: z.string().optional(),
  fullName: z.string().min(1, "validation.nameRequired").max(120, "validation.max120"),
  role: z.string().min(1, "validation.roleRequired"),
  status: z.enum(["ACTIVE", "INACTIVE"]),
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

/** User form values (create and update). */
export type UserFormData = {
  id?: string;
  email: string;
  fullName: string;
  password?: string;
  role: string;
  status?: "ACTIVE" | "INACTIVE";
  description?: string;
  jobTitle?: string;
  location?: string;
  phoneNumber?: string;
  website?: string;
  birthDate?: string;
};
