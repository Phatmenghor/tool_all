import { z } from "zod";

export const providerSchema = z.object({
  status: z.boolean(),
  priority: z.number().int().min(1).max(1000),
  display_name: z.string().min(1).max(50),
  manual_upload_enabled: z.boolean(),
  allowed_origins: z.array(z.string()).optional(),
});

export type ProviderFormValues = z.infer<typeof providerSchema>;
