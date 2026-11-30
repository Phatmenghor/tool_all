import { z } from "zod";

export const createUserSchema = z.object({
  email: z.string().min(1, "Email is required").email("Enter a valid email"),
  displayName: z.string().min(1, "Name is required").max(120),
  password: z.string().min(8, "Password must be at least 8 characters").max(100),
  role: z.enum(["ADMIN", "EDITOR", "USER"]),
  plan: z.enum(["FREE", "PRO", "BUSINESS"]),
});

export const updateUserSchema = z.object({
  id: z.string().min(1),
  email: z.string().optional(),
  displayName: z.string().min(1, "Name is required").max(120),
  role: z.enum(["ADMIN", "EDITOR", "USER"]),
  plan: z.enum(["FREE", "PRO", "BUSINESS"]),
  status: z.enum(["ACTIVE", "INACTIVE"]),
});

export type UserFormData = {
  id?: string;
  email: string;
  displayName: string;
  password?: string;
  role: "ADMIN" | "EDITOR" | "USER";
  plan: "FREE" | "PRO" | "BUSINESS";
  status?: "ACTIVE" | "INACTIVE";
};
