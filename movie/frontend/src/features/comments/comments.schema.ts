import { z } from "zod";

/** Trims comment text and enforces its length limits. */
export const commentSchema = z.object({
  content: z.string().trim().min(1).max(2000),
});

export type CommentFormValues = z.infer<typeof commentSchema>;
