/** Zod validation schemas for users. */
import { z } from "zod";

export const createUserSchema = z.object({
  email: z.string().min(1, "Email is required").email("Enter a valid email"),
  fullName: z.string().min(1, "Name is required").max(120),
  password: z.string().min(8, "Password must be at least 8 characters").max(100),
  role: z.string().min(1, "Role is required"),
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

export const updateUserSchema = z.object({
  id: z.string().min(1),
  email: z.string().optional(),
  fullName: z.string().min(1, "Name is required").max(120),
  role: z.string().min(1, "Role is required"),
  status: z.enum(["ACTIVE", "INACTIVE"]),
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
