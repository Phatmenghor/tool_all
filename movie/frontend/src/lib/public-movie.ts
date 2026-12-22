import { cache } from "react";
import { fetchPublicMovieById } from "@/features/movies/movies.service";
import { isAxiosError } from "axios";
import { notFound } from "next/navigation";
import { isUuid } from "@/lib/uuid";
import type { Movie } from "@/features/movies";

export const publicMovie = cache(async (id: string): Promise<Movie> => {
  if (!isUuid(id)) notFound();
  try {
    return await fetchPublicMovieById(id);
  } catch (error) {
    if (isAxiosError(error) && error.response?.status === 404) notFound();
    throw error;
  }
});
