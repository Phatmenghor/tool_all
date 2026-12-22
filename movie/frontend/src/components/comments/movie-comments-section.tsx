"use client";

import {
  commentSchema,
  type MovieComment,
  fetchPublicComments,
  createComment,
  updateComment,
  deleteComment,
} from "@/features/comments";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AppButton } from "@/components/custom/app-button";
import { AppTextarea } from "@/components/custom/app-textarea";
import { showToast } from "@/components/shared/common/show-toast";
import { ROUTES } from "@/constants";
import { useI18n } from "@/context/i18n-provider";
import { isAdministrator } from "@/lib/access";
import { getErrorMessage } from "@/lib/errors";
import { useAuthState } from "@/redux/features/auth/store/state/auth-state";

/** Displays a movie's discussion and comment controls. */
export function MovieCommentsSection({ movieId }: { movieId: string }) {
  return <Comments key={movieId} movieId={movieId} />;
}

function Comments({ movieId }: { movieId: string }) {
  const { t, formatDate } = useI18n();
  const { isAuthenticated, currentUser } = useAuthState();
  const [comments, setComments] = useState<MovieComment[]>([]);
  const [request, setRequest] = useState({ pageNo: 1 });
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<MovieComment | null>(null);
  const busy = loading || saving;

  function load(pageNo: number) {
    setError("");
    setLoading(true);
    setRequest({ pageNo });
  }

  useEffect(() => {
    const controller = new AbortController();
    const body = { movieId, pageNo: request.pageNo, pageSize: 10, sortBy: "createdAt", sortDirection: "DESC" };
    fetchPublicComments(body, controller.signal)
      .then(page => {
        if (controller.signal.aborted) return;
        setComments(previous => {
          if (request.pageNo === 1) return page.content;
          const ids = new Set(previous.map(comment => comment.id));
          return [...previous, ...page.content.filter(comment => !ids.has(comment.id))];
        });
        setHasNext(page.hasNext);
      })
      .catch(reason => {
        if (!controller.signal.aborted) setError(getErrorMessage(reason));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [movieId, request]);

  async function mutate(action: "created" | "updated" | "deleted", id?: string) {
    if (busy) return;
    setSaving(true);
    try {
      if (action === "deleted") {
        if (!id) return;
        await deleteComment(id);
        setEditing(null);
      } else {
        const result = commentSchema.safeParse({ content: action === "created" ? draft : editing?.content });
        if (!result.success) {
          showToast.error(t("validation.correctFields"));
          return;
        }
        if (action === "created") {
          await createComment({ movie_id: movieId, ...result.data });
          setDraft("");
        } else {
          if (!id) return;
          await updateComment(id, result.data);
          setEditing(null);
        }
      }
      showToast.success(t("comments." + action));
      load(1);
    } catch (reason) {
      showToast.error(getErrorMessage(reason));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="my-8 max-w-3xl space-y-4">
      <h2>{t("comments.title")}</h2>
      {isAuthenticated ? (
        <form
          className="space-y-2"
          onSubmit={event => {
            event.preventDefault();
            void mutate("created");
          }}
        >
          <AppTextarea
            maxLength={2000}
            aria-label={t("comments.content")}
            placeholder={t("comments.placeholder")}
            value={draft}
            disabled={saving}
            onChange={event => setDraft(event.target.value)}
          />
          <AppButton type="submit" disabled={busy || !draft.trim()}>{t("comments.submit")}</AppButton>
        </form>
      ) : (
        <Link
          className="underline"
          href={{ pathname: ROUTES.AUTH.LOGIN, query: { next: `/movies/${encodeURIComponent(movieId)}` } }}
        >
          {t("comments.signInToComment")}
        </Link>
      )}
      {comments.map(comment => {
        const canManage = isAuthenticated && (isAdministrator(currentUser) || currentUser?.id === comment.user_id);
        return (
          <article key={comment.id} className="space-y-2 border-t py-3">
            <header className="flex flex-wrap items-center gap-2">
              <strong>{comment.author_name}</strong>
              <time className="text-sm" dateTime={comment.created_at}>{formatDate(comment.created_at)}</time>
            </header>
            {canManage && editing?.id === comment.id ? (
              <>
                <AppTextarea
                  maxLength={2000}
                  aria-label={t("comments.content")}
                  value={editing.content}
                  disabled={saving}
                  onChange={event => setEditing({ ...editing, content: event.target.value })}
                />
                <div className="flex gap-2">
                  <AppButton
                    disabled={busy || !editing.content.trim()}
                    onClick={() => mutate("updated", comment.id)}
                  >
                    {t("comments.save")}
                  </AppButton>
                  <AppButton variant="outline" disabled={saving} onClick={() => setEditing(null)}>{t("comments.cancel")}</AppButton>
                </div>
              </>
            ) : (
              <>
                <p className="whitespace-pre-wrap break-words">{comment.content}</p>
                {canManage && <div className="flex gap-2">
                  <AppButton variant="outline" disabled={busy} onClick={() => setEditing(comment)}>{t("comments.edit")}</AppButton>
                  <AppButton
                    variant="outline"
                    disabled={busy}
                    onClick={() => mutate("deleted", comment.id)}
                  >
                    {t("comments.delete")}
                  </AppButton>
                </div>}
              </>
            )}
          </article>
        );
      })}
      {loading && <p role="status">{t("common.loading")}</p>}
      {error ? (
        <div role="alert">
          <p>{error}</p>
          <AppButton disabled={busy} onClick={() => load(request.pageNo)}>{t("common.retry")}</AppButton>
        </div>
      ) : !loading && !comments.length && <p>{t("comments.empty")}</p>}
      {!error && hasNext && <AppButton disabled={busy} onClick={() => load(request.pageNo + 1)}>{t("comments.loadMore")}</AppButton>}
    </section>
  );
}
