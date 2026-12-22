"use client";

import { useEffect, useState } from "react";
import type { Movie } from "@/features/movies";
import { AppButton } from "@/components/custom/app-button";
import { useI18n } from "@/context/i18n-provider";

function frameUrl(movie: Movie) {
  if (!movie.embed_url) return null;
  try {
    const url = new URL(movie.embed_url);
    if (!["https:", "http:"].includes(url.protocol)) return null;
    if (movie.provider === "PEERTUBE") url.searchParams.set("api", "1");
    return url.href;
  } catch {
    return null;
  }
}

export function Player({ movie }: { movie: Movie }) {
  const src = frameUrl(movie);
  return <MovieFrame key={movie.id + src} src={src} movie={movie} />;
}

function MovieFrame({ src, movie }: { src: string | null; movie: Movie }) {
  const { t } = useI18n();
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  useEffect(() => {
    if (!src || status !== "loading") return;
    const timer = setTimeout(() => setStatus("unavailable"), 15000);
    return () => clearTimeout(timer);
  }, [src, status]);

  const name = movie.provider ?? movie.title;
  return (
    <div className="player-box">
      {!src || status === "unavailable" ? (
        <div className="player player-state" role="alert">
          <p>{t("player.unavailable")}</p>
          {src && <AppButton onClick={() => setStatus("loading")}>{t("errors.retry")}</AppButton>}
        </div>
      ) : (
        <div className="player-wrap">
          <iframe className="player" src={src}
            title={t("player.providerTitle", { title: movie.title, name })}
            sandbox="allow-scripts allow-same-origin allow-presentation"
            allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
            allowFullScreen referrerPolicy="strict-origin-when-cross-origin"
            onLoad={() => setStatus("ready")} onError={() => setStatus("unavailable")}
          />
          {status === "loading" && <div className="player-loading" role="status">{t("player.loading", { name })}</div>}
        </div>
      )}
    </div>
  );
}
