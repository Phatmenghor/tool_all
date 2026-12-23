"use client";

/* Reads a sound file once and keeps only its outline (peaks), length, sample rate and channel count. */
import { useEffect, useState } from "react";
import { computePeaks } from "@/lib/audio-wave";

export type WaveData =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; peaks: Float32Array; duration: number; sampleRate: number; channels: number }
  | { status: "none"; reason: "too-big" | "failed" };

const BINS = 1200;
/** A wave of anything larger would hold too much memory while decoding. */
export const MAX_WAVE_BYTES = 120 * 1024 * 1024;

const cache = new WeakMap<Blob, WaveData>();

/** Decodes a file into waveform peaks. */
export function useWaveform(blob: Blob | null, enabled = true): WaveData {
  const [wave, setWave] = useState<WaveData>(() => (blob ? (cache.get(blob) ?? { status: "idle" }) : { status: "idle" }));
  useEffect(() => {
    if (!blob || !enabled) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
      setWave({ status: "idle" });
      return;
    }
    const hit = cache.get(blob);
    if (hit) {
      setWave(hit);
      return;
    }
    let alive = true;
    const done = (w: WaveData) => {
      cache.set(blob, w);
      if (alive) setWave(w);
    };
    if (blob.size > MAX_WAVE_BYTES) {
      done({ status: "none", reason: "too-big" });
      return;
    }
    setWave({ status: "loading" });
    (async () => {
      const Ctx =
        typeof window !== "undefined"
          ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
          : undefined;
      if (!Ctx) return done({ status: "none", reason: "failed" });
      const ctx = new Ctx();
      try {
        const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
        const channels = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i));
        done({
          status: "ready",
          peaks: computePeaks(channels, BINS),
          duration: buf.duration,
          sampleRate: buf.sampleRate,
          channels: buf.numberOfChannels,
        });
      } catch {
        done({ status: "none", reason: "failed" });
      } finally {
        void ctx.close().catch(() => undefined);
      }
    })();
    return () => {
      alive = false;
    };
  }, [blob, enabled]);
  return wave;
}
