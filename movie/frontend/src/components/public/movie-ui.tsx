"use client";
import { useState } from "react";
import { AppImage } from "@/components/custom/app-image";
import Link from "next/link";
import { Clapperboard, Star } from "lucide-react";
import { useI18n } from "@/context/i18n-provider";
import { movieClassifications } from "@/lib/localized-catalog";
import type { Movie } from "@/features/movies";

export function MoviePoster({ src, size = 32 }: { src: string | null; size?: number }) {
  const [failed, setFailed] = useState<string | null>(null);
  return src && src !== failed ? (
    <AppImage src={src} alt="" responsive className="absolute inset-0 h-full w-full"
      onError={() => setFailed(src)} />
  ) : <Clapperboard size={size} aria-hidden="true" />;
}

export function MovieGrid({
  movies,
  scrollOnMobile = false,
}: {
  movies: Movie[];
  scrollOnMobile?: boolean;
}) {
  const { t, locale, formatNumber } = useI18n();
  if (!movies.length) return <p className="empty">{t("movies.empty")}</p>;
  return (
    <div className={scrollOnMobile ? "movie-grid movie-rail" : "movie-grid"}>
      {movies.map((movie) => {
        const { category, movieType, group } = movieClassifications(movie, locale);
        const classifications = [category, movieType, group].filter(Boolean).join(" · ");
        const rating = formatNumber(movie.rating, {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        });
        return (
          <Link
            key={movie.id}
            className="movie-card"
            href={"/movies/" + movie.id}
          >
            <div className="movie-placeholder">
              <MoviePoster src={movie.thumbnail_url} />
              <span className="rating" aria-label={t("movies.rating") + " " + rating}>
                <Star size={13} aria-hidden="true" />{" "}
                {rating}
              </span>
            </div>
            <div className="movie-card-info">
              <strong>{movie.title}</strong>
              {classifications && <span>{classifications}</span>}
            </div>
          </Link>
        );
      })}
    </div>
  );
}
