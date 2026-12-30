"use client";

/* A few small pictures taken along a video, for the strip behind the timeline. Best effort: when the browser cannot read the picture the strip stays plain. */
import { useEffect, useState } from "react";

/** Extracts frames from a video for the timeline. */
export function useFilmstrip(url: string | null, duration: number, count: number, enabled: boolean): string[] {
  const [frames, setFrames] = useState<string[]>([]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    setFrames([]);
    if (!enabled || !url || !duration || typeof document === "undefined") return;
    let alive = true;
    const video = document.createElement("video");
    video.muted = true;
    video.preload = "auto";
    video.playsInline = true;
    video.src = url;
    const canvas = document.createElement("canvas");
    const out: string[] = [];
    const cleanup = () => {
      video.removeAttribute("src");
      video.load();
    };
    const grab = async () => {
      try {
        const ratio = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 16 / 9;
        canvas.height = 72;
        canvas.width = Math.max(16, Math.round(72 * ratio));
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        for (let i = 0; i < count && alive; i++) {
          const t = Math.min(duration - 0.05, ((i + 0.5) / count) * duration);
          await new Promise<void>((resolve, reject) => {
            const onSeek = () => {
              video.removeEventListener("seeked", onSeek);
              resolve();
            };
            video.addEventListener("seeked", onSeek);
            video.addEventListener("error", () => reject(new Error("seek")), { once: true });
            video.currentTime = Math.max(0, t);
          });
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          out.push(canvas.toDataURL("image/jpeg", 0.6));
          if (alive) setFrames([...out]);
        }
      } catch {
        /* a plain strip is fine */
      } finally {
        cleanup();
      }
    };
    const onMeta = () => void grab();
    video.addEventListener("loadeddata", onMeta, { once: true });
    return () => {
      alive = false;
      video.removeEventListener("loadeddata", onMeta);
      cleanup();
    };
  }, [url, duration, count, enabled]);
  return frames;
}
