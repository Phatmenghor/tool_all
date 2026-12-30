/* Tools that build a new video frame by frame: the merger and the speed changer. They read pictures and sound
 * from each clip, place them on one timeline and encode the result once. */
import { choice } from "../shared/report";
import type { ReportEngine } from "../shared/report";
import { StreamStretcher, resample } from "./audio-stretch";
import {
  MAX_DURATION_S,
  fmtTime,
  loadMedia,
  mimeOf,
  needFiles,
  num,
  openVideo,
  outFile,
  outputFormat,
  qualityOf,
  sameContainer,
  sizeLabel,
  stem,
  videoError,
  type ContainerName,
  type Mb,
  type VideoInfo,
} from "./common";
import { runtimeT } from "@/i18n/runtime";

const RATE = 48_000;
const CHUNK_S = 0.5; // seconds of sound sent to the muxer at a time (it needs both tracks to move together)
const even = (n: number) => Math.max(16, Math.round(n / 2) * 2);

/** How a clip opens (from black) or closes (to black), and for how long. */
export interface EdgeAnimation {
  kind: TransitionKind;
  seconds: number;
}
interface ClipPlan {
  file: File;
  info: VideoInfo;
  start: number;
  end: number;
  speed: number;
  intro?: EdgeAnimation;
  outro?: EdgeAnimation;
}
interface ComposeOpts {
  width: number;
  height: number;
  ext: ContainerName;
  quality: unknown;
  bar: string;
  audio: boolean;
  fpsCap: number;
  /** Animated join between clips: `seconds` of overlap, and which look to use at each cut (cut i is between clip i and i + 1). */
  transition?: { seconds: number; kinds: TransitionKind[] };
  onProgress?: (pct: number, detail?: string) => void;
}

export type TransitionKind = "fade" | "dip" | "slide_left" | "slide_right" | "slide_up" | "slide_down" | "wipe" | "circle" | "zoom";
const MIXED: TransitionKind[] = ["fade", "slide_left", "circle", "zoom", "wipe", "slide_up", "dip", "slide_right", "slide_down"];
const smooth = (p: number) => p * p * (3 - 2 * p);

/** Draws one frame of a transition: the outgoing picture `a`, the incoming picture `b`, and how far along it is (0 to 1). */
function drawTransition(
  ctx: OffscreenCanvasRenderingContext2D,
  kind: TransitionKind,
  a: CanvasImageSource | null,
  b: CanvasImageSource,
  progress: number,
  W: number,
  H: number,
) {
  const p = kind === "fade" || kind === "dip" ? progress : smooth(progress);
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, W, H);
  const put = (img: CanvasImageSource, x = 0, y = 0, alpha = 1, scale = 1) => {
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, x + (W - W * scale) / 2, y + (H - H * scale) / 2, W * scale, H * scale);
  };
  if (!a) put(b);
  else if (kind === "fade") {
    put(a);
    put(b, 0, 0, p);
  } else if (kind === "dip") {
    if (p < 0.5) put(a, 0, 0, 1 - 2 * p);
    else put(b, 0, 0, 2 * p - 1);
  } else if (kind === "slide_left") {
    put(a, -p * W);
    put(b, (1 - p) * W);
  } else if (kind === "slide_right") {
    put(a, p * W);
    put(b, -(1 - p) * W);
  } else if (kind === "slide_up") {
    put(a, 0, -p * H);
    put(b, 0, (1 - p) * H);
  } else if (kind === "slide_down") {
    put(a, 0, p * H);
    put(b, 0, -(1 - p) * H);
  } else if (kind === "wipe") {
    put(a);
    ctx.beginPath();
    ctx.rect(0, 0, p * W, H);
    ctx.clip();
    put(b);
  } else if (kind === "circle") {
    put(a);
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, (p * Math.hypot(W, H)) / 2, 0, Math.PI * 2);
    ctx.clip();
    put(b);
  } else {
    put(b, 0, 0, 1, 1.25 - 0.25 * p);
    put(a, 0, 0, 1 - p, 1 + 0.5 * p);
  } // zoom: the old picture rushes at you while the new one settles
  ctx.restore();
}

interface TailFrame {
  u: number;
  bmp: ImageBitmap;
}

/** Down-mixes or up-mixes decoded sound to two channels at 48 kHz. */
function toStereo(buf: AudioBuffer): Float32Array[] {
  const ch = buf.numberOfChannels;
  const left = buf.getChannelData(0);
  const right = ch > 1 ? buf.getChannelData(1) : left;
  return [resample(left, buf.sampleRate, RATE), resample(right, buf.sampleRate, RATE)];
}

function makeBuffer(l: Float32Array, r: Float32Array): AudioBuffer {
  const b = new AudioBuffer({ length: l.length, numberOfChannels: 2, sampleRate: RATE });
  b.copyToChannel(l as Float32Array<ArrayBuffer>, 0);
  b.copyToChannel(r as Float32Array<ArrayBuffer>, 1);
  return b;
}

async function compose(mb: Mb, clips: ClipPlan[], o: ComposeOpts): Promise<Blob> {
  const output = new mb.Output({ format: outputFormat(mb, o.ext), target: new mb.BufferTarget() });
  const canvas = new OffscreenCanvas(o.width, o.height);
  const ctx = canvas.getContext("2d")!;
  const vCodec = await mb.getFirstEncodableVideoCodec(output.format.getSupportedVideoCodecs(), { width: o.width, height: o.height });
  if (!vCodec) throw videoError("UNSUPPORTED_CODEC", runtimeT("engineErrors.video.thisBrowserCannotWriteVideoIn"));
  const vSource = new mb.CanvasSource(canvas, { codec: vCodec, quality: qualityOf(mb, o.quality) });
  output.addVideoTrack(vSource);
  let aSource: InstanceType<Mb["AudioBufferSource"]> | null = null;
  if (o.audio) {
    const aCodec = await mb.getFirstEncodableAudioCodec(output.format.getSupportedAudioCodecs(), { numberOfChannels: 2, sampleRate: RATE });
    if (aCodec) {
      aSource = new mb.AudioBufferSource({ codec: aCodec, quality: mb.QUALITY_MEDIUM });
      output.addAudioTrack(aSource);
    }
  }
  await output.start();

  const T = o.transition?.seconds ?? 0;
  const total = clips.reduce((s, c) => s + (c.end - c.start) / c.speed, 0) - Math.max(0, clips.length - 1) * T;
  const black = new OffscreenCanvas(o.width, o.height);
  black.getContext("2d")!.fillRect(0, 0, o.width, o.height);
  const inCanvas = new OffscreenCanvas(o.width, o.height);
  const inCtx = inCanvas.getContext("2d")!;
  const scale = Math.min(1, 960 / o.width); // the outgoing pictures are kept at reduced size, which is fine for a moving transition
  let prevTail: TailFrame[] = [];
  let prevAudioTail: { l: Float32Array; r: Float32Array } | null = null;
  let prevClipOut = 0;
  let offset = 0;
  let nextFrame = 0;
  const bitmaps: ImageBitmap[] = []; // every transition picture, so a failed merge still frees them
  try {
    for (let ci = 0; ci < clips.length; ci++) {
      const c = clips[ci];
      const clipOut = (c.end - c.start) / c.speed;
      const hasPrev = ci > 0 && T > 0;
      const hasNext = ci < clips.length - 1 && T > 0;
      const kind = o.transition?.kinds[ci - 1] ?? "fade";
      const myTail: TailFrame[] = [];
      const tailN = hasNext ? Math.round(T * RATE) : 0;
      const audioTail = { l: new Float32Array(tailN), r: new Float32Array(tailN) };
      const vt = await c.info.input.getPrimaryVideoTrack();
      const at = await c.info.input.getPrimaryAudioTrack();
      const doVideo = async () => {
        const sink = new mb.CanvasSink(vt!);
        for await (const wf of sink.canvases(c.start, c.end)) {
          const u = (wf.timestamp - c.start) / c.speed;
          const t = offset + u;
          const inTail = hasNext && u >= clipOut - T;
          if (!inTail && o.fpsCap > 0) {
            if (t + 1e-6 < nextFrame) continue;
            nextFrame = Math.max(nextFrame + 1 / o.fpsCap, t + 0.001);
          }
          if (inTail && myTail.length && u - myTail[myTail.length - 1].u < 1 / 30 - 1e-6) continue;
          const src = wf.canvas;
          const k = Math.min(o.width / src.width, o.height / src.height);
          const w = Math.round(src.width * k);
          const h = Math.round(src.height * k);
          inCtx.fillStyle = o.bar;
          inCtx.fillRect(0, 0, o.width, o.height);
          inCtx.drawImage(src, Math.round((o.width - w) / 2), Math.round((o.height - h) / 2), w, h);
          if (inTail) {
            // these pictures are blended into the start of the next clip instead of being written now
            const bmp = await createImageBitmap(inCanvas, {
              resizeWidth: Math.round(o.width * scale),
              resizeHeight: Math.round(o.height * scale),
            });
            bitmaps.push(bmp);
            myTail.push({ u, bmp });
            continue;
          }
          if (hasPrev && u < T && prevTail.length) {
            const want = prevClipOut - T + u;
            let best = prevTail[0];
            for (const f of prevTail) if (Math.abs(f.u - want) < Math.abs(best.u - want)) best = f;
            drawTransition(ctx, kind, best.bmp, inCanvas, u / T, o.width, o.height);
          } else if (c.intro && u < c.intro.seconds)
            drawTransition(ctx, c.intro.kind, black, inCanvas, u / c.intro.seconds, o.width, o.height);
          else if (c.outro && u >= clipOut - c.outro.seconds)
            drawTransition(ctx, c.outro.kind, inCanvas, black, (u - (clipOut - c.outro.seconds)) / c.outro.seconds, o.width, o.height);
          else ctx.drawImage(inCanvas, 0, 0);
          await vSource.add(t, Math.max(wf.duration / c.speed, 0.001));
          o.onProgress?.(Math.min(97, Math.round(((t + wf.duration) / total) * 100)), `${ci + 1} / ${clips.length}`);
        }
      };
      const doAudio = async () => {
        if (aSource) {
          const want = Math.round(clipOut * RATE);
          let written = 0;
          const headN = hasPrev && prevAudioTail ? prevAudioTail.l.length : 0;
          const emit = async (l: Float32Array, r: Float32Array) => {
            const take = Math.min(l.length, want - written);
            if (take <= 0) return;
            const outL = l.slice(0, take);
            const outR = r.slice(0, take);
            const tailStart = want - tailN;
            const inN = c.intro ? Math.round(c.intro.seconds * RATE) : 0;
            const outN = c.outro ? Math.round(c.outro.seconds * RATE) : 0;
            for (let i = 0; i < take; i++) {
              const g = written + i;
              if (g < inN || g >= want - outN) {
                // the sound fades in and out with the picture
                const gain = g < inN ? g / inN : (want - g) / outN;
                outL[i] *= gain;
                outR[i] *= gain;
              }
              if (g < headN) {
                // the start of this clip fades in while the end of the last one fades out
                const x = (g / headN) * (Math.PI / 2);
                outL[i] = outL[i] * Math.sin(x) + prevAudioTail!.l[g] * Math.cos(x);
                outR[i] = outR[i] * Math.sin(x) + prevAudioTail!.r[g] * Math.cos(x);
              }
              if (g >= tailStart) {
                audioTail.l[g - tailStart] = outL[i];
                audioTail.r[g - tailStart] = outR[i];
              }
            }
            const keep = Math.max(0, Math.min(take, tailStart - written));
            if (keep > 0) await aSource!.add(makeBuffer(outL.subarray(0, keep), outR.subarray(0, keep)));
            written += take;
          };
          if (at && (await at.canDecode())) {
            const asink = new mb.AudioBufferSink(at);
            const stretch = c.speed === 1 ? null : new StreamStretcher(2, c.speed);
            const l: Float32Array[] = [];
            const r: Float32Array[] = [];
            let have = 0;
            const flush = async (all: boolean) => {
              while (have >= (all ? 1 : CHUNK_S * RATE)) {
                const n = all ? have : Math.round(CHUNK_S * RATE);
                const cat = (parts: Float32Array[]) => {
                  const x = new Float32Array(n);
                  let p = 0;
                  while (p < n && parts.length) {
                    const a = parts[0];
                    const t = Math.min(a.length, n - p);
                    x.set(a.subarray(0, t), p);
                    p += t;
                    if (t === a.length) parts.shift();
                    else parts[0] = a.subarray(t);
                  }
                  return x;
                };
                await emit(cat(l), cat(r));
                have -= n;
              }
            };
            for await (const wb of asink.buffers(c.start, c.end)) {
              let [bl, br] = toStereo(wb.buffer);
              if (stretch) {
                stretch.push([bl, br]);
                [bl, br] = stretch.pull();
              }
              l.push(bl);
              r.push(br);
              have += bl.length;
              await flush(false);
            }
            if (stretch) {
              stretch.finish();
              const [bl, br] = stretch.pull();
              l.push(bl);
              r.push(br);
              have += bl.length;
            }
            await flush(true);
          }
          while (written < want) {
            // silence for clips without sound, or to finish the last fraction
            const n = Math.min(RATE, want - written);
            await emit(new Float32Array(n), new Float32Array(n));
          }
        }
      };
      // the muxer holds a track back until the other has caught up, so both must run together
      await Promise.all([doVideo(), doAudio()]);
      for (const f of prevTail) f.bmp.close();
      prevTail = myTail;
      prevAudioTail = audioTail;
      prevClipOut = clipOut;
      offset += clipOut - (hasNext ? T : 0);
    }
    for (const f of prevTail) f.bmp.close();
    await output.finalize();
  } catch (error) {
    await output.cancel().catch(() => {});
    throw error;
  } finally {
    for (const bmp of bitmaps) bmp.close(); // closing twice is harmless
  }
  return new Blob([output.target.buffer!], { type: mimeOf(o.ext) });
}

const SIZES: Record<string, [number, number]> = {
  "1920x1080": [1920, 1080],
  "1280x720": [1280, 720],
  "854x480": [854, 480],
  "1080x1920": [1080, 1920],
};

export const videoMerger: ReportEngine = async ({ options: o, files, onProgress }) => {
  const list = needFiles(files, 2, 10, "video clip");
  const mb = await loadMedia();
  const infos: VideoInfo[] = [];
  for (const f of list) infos.push(await openVideo(mb, f));
  const total = infos.reduce((s, i) => s + i.duration, 0);
  if (total > MAX_DURATION_S)
    throw videoError("MEDIA_TOO_LONG", runtimeT("engineErrors.video.theClipsAddUpToMore", { MAX_DURATION_S: MAX_DURATION_S / 60 }));
  const [width, height] = SIZES[String(o.size ?? "first")] ?? [even(infos[0].width), even(infos[0].height)];
  const to = choice(o, "to", ["mp4", "webm", "mov", "mkv"] as const, "mp4") as ContainerName;
  // animated join: the overlap can be at most a little under half of the shortest clip, so every clip keeps some time of its own
  const look = String(o.transition ?? "fade");
  const shortest = Math.min(...infos.map((i) => i.duration));
  const wanted = Math.min(Math.max(num(o.transition_s, 0.5), 0.2), 3);
  const seconds = Math.min(wanted, shortest / 2.2);
  const kinds =
    look === "none" || seconds < 0.1
      ? null
      : (Array.from({ length: list.length - 1 }, (_, i) => (look === "mixed" ? MIXED[i % MIXED.length] : look)) as TransitionKind[]);
  const blob = await compose(
    mb,
    list.map((file, i) => ({ file, info: infos[i], start: 0, end: infos[i].duration, speed: 1 })),
    {
      width,
      height,
      ext: to,
      quality: o.quality,
      bar: "#000000",
      audio: infos.some((i) => i.hasAudio),
      fpsCap: num(o.fps, 30),
      ...(kinds ? { transition: { seconds, kinds } } : {}),
      onProgress,
    },
  );
  const length = total - (kinds ? (list.length - 1) * seconds : 0);
  return outFile(blob, `merged.${to}`, {
    clips: list.length,
    length: fmtTime(length),
    transition: kinds ? `${look} (${seconds.toFixed(1)} s)` : "none",
    size: `${width} x ${height}`,
    file: sizeLabel(blob.size),
    ...(kinds && seconds < wanted ? { note: "The animation was shortened because a clip is short" } : {}),
  });
};

/** Nothing was asked to change: hand back the original, so no quality is lost to re-encoding. */
const unchanged = (file: File) =>
  outFile(file, file.name, { note: "Nothing to change, so this is your original file", size: sizeLabel(file.size) });

export const videoSpeed: ReportEngine = async ({ options: o, files, onProgress }) => {
  const [file] = needFiles(files, 1, 1);
  const mb = await loadMedia();
  const info = await openVideo(mb, file);
  const speed = num(o.speed, 1);
  if (speed < 0.25 || speed > 4) throw videoError("INVALID_NUMBER", runtimeT("engineErrors.video.speedMustBeBetween025"));
  if (info.duration / speed > 1800)
    throw videoError(
      "OUTPUT_TOO_LONG",
      runtimeT("engineErrors.video.theResultWouldBeMinutesLong", { round: Math.round(info.duration / speed / 60) }),
    );
  const to = choice(o, "to", ["same", "mp4", "webm", "mov", "mkv"] as const, "same");
  const ext = to === "same" ? sameContainer(info.container) : (to as ContainerName);
  if (speed === 1 && to === "same" && String(o.audio ?? "keep") === "keep") return unchanged(file);
  const fpsOpt = choice(o, "fps", ["auto", "24", "30", "60"] as const, "auto");
  const fpsCap = fpsOpt === "auto" ? (speed > 1 ? 60 : 0) : Number(fpsOpt);
  const blob = await compose(mb, [{ file, info, start: 0, end: info.duration, speed }], {
    width: even(info.width),
    height: even(info.height),
    ext,
    quality: o.quality,
    bar: "#000000",
    audio: info.hasAudio && choice(o, "audio", ["keep", "mute"] as const, "keep") === "keep",
    fpsCap,
    onProgress,
  });
  return outFile(blob, `${stem(file.name)}-${speed}x.${ext}`, {
    speed: `${speed}x`,
    length: fmtTime(info.duration / speed),
    size: sizeLabel(blob.size),
  });
};

/** Cuts one part out of a video and opens / closes it with an animation (from and to black), sound included. */
export async function animateClip(
  file: File,
  start: number,
  end: number,
  o: {
    intro?: EdgeAnimation;
    outro?: EdgeAnimation;
    quality: unknown;
    ext: ContainerName;
    onProgress?: (pct: number, detail?: string) => void;
  },
): Promise<Blob> {
  const mb = await loadMedia();
  const info = await openVideo(mb, file);
  const stop = Math.min(end, info.duration);
  const len = stop - start;
  const cap = (a?: EdgeAnimation) => (a ? { ...a, seconds: Math.min(a.seconds, len / 2.2) } : undefined);
  return compose(mb, [{ file, info, start, end: stop, speed: 1, intro: cap(o.intro), outro: cap(o.outro) }], {
    width: even(info.width),
    height: even(info.height),
    ext: o.ext,
    quality: o.quality,
    bar: "#000000",
    audio: info.hasAudio,
    fpsCap: 0,
    onProgress: o.onProgress,
  });
}
