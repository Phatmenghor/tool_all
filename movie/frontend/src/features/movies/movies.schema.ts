import { z } from "zod";

/** Validates movie metadata and classification IDs. */
export const movieSchema = z.object({
  title: z.string().trim().min(1).max(200),
  rating: z.number().min(0).max(10).multipleOf(0.1),
  thumbnail_url: z.string().max(255).nullable(),
  provider: z.enum(["DAILYMOTION", "RUMBLE", "PEERTUBE"]).nullable(),
  video_url: z.string().trim().max(2048).pipe(z.url()).nullable(),
  duration_seconds: z.number().int().min(0).nullable(),
  category_id: z.string().nullable(),
  movie_type_id: z.string().nullable(),
  group_id: z.string().nullable(),
});

export type MovieFormValues = z.infer<typeof movieSchema>;
