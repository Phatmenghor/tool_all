import { MovieCommentsSection } from "@/components/comments/movie-comments-section";
import { getT } from "@/i18n/server";
import { localizedMetadata } from "@/i18n/metadata";
import Link from "next/link";
import { publicMovie } from "@/lib/public-movie";
import { Player } from "@/components/public/player";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { t } = await getT();
  const { title } = await publicMovie(id);
  return localizedMetadata("/watch/" + id, "movies.details", {
    title: t("watch.title", { title }),
  });
}

export default async function WatchPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { t } = await getT();
  const movie = await publicMovie(id);
  return (
    <>
      <Link className="back" href={"/movies/" + movie.id}>
        ← {t("movies.details")}
      </Link>
      <h1>{movie.title}</h1>
      <Player movie={movie} />
      <MovieCommentsSection movieId={movie.id} />
    </>
  );
}
