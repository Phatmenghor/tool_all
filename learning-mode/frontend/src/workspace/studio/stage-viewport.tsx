"use client";

/* The canvas stage: content centred, wheel / pinch / drag to zoom and pan, Fit and 100% on demand. Content is drawn in its own pixel space and scaled by CSS. */
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import { cn } from "@/lib/utils";
import { clampZoom, fitScale, pinchView, zoomAt, type Size, type View } from "./image-view-math";
import { useLatest } from "@/hooks/use-latest";

export interface StageApi {
  fit: () => void;
  actual: () => void;
  zoomBy: (factor: number) => void;
}

interface Props {
  /** Size of the content in its own pixels. */
  width: number;
  height: number;
  /** Changing this goes back to Fit (a different image). */
  resetKey?: string;
  children: (scale: number) => ReactNode;
  apiRef?: Ref<StageApi>;
  onScale?: (scale: number, fitted: boolean) => void;
  /** Dragging on the stage pans (false while a tool, for example the crop box, owns the pointer). */
  className?: string;
  label: string;
}

const STEP = 1.25;

/** Zoomable and pannable stage that holds the image preview. */
export function StageViewport({ width, height, resetKey, children, apiRef, onScale, className, label }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Size>({ w: 0, h: 0 });
  const [view, setView] = useState<View>({ scale: 1, x: 0, y: 0 });
  const [fitted, setFitted] = useState(true);
  const pointers = useRef(new Map<number, [number, number]>());
  const gesture = useRef<{ view: View; a?: [number, number]; b?: [number, number]; id?: number; px: number; py: number } | null>(null);
  const [panning, setPanning] = useState(false);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // A different image or size starts at Fit.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
  useEffect(() => setFitted(true), [resetKey, width, height]);

  const fit = fitScale(box, { w: width, h: height });
  const shown: View = fitted ? { scale: fit, x: 0, y: 0 } : view;

  useEffect(() => {
    onScale?.(shown.scale, fitted);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown.scale, fitted]);

  const commit = useCallback((v: View) => {
    setFitted(false);
    setView(v);
  }, []);

  const current = useLatest(shown);
  const fittedRef = useLatest(fitted);

  useImperativeHandle(
    apiRef,
    () => ({
      fit: () => setFitted(true),
      actual: () => commit({ scale: 1, x: 0, y: 0 }),
      zoomBy: (f: number) => commit(zoomAt(current.current, current.current.scale * f, 0, 0)),
    }),
    [commit, current],
  );

  // The wheel needs a non-passive listener to stop the page scrolling while zooming.
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const rect = el.getBoundingClientRect();
      const cx = e.clientX - rect.left - rect.width / 2;
      const cy = e.clientY - rect.top - rect.height / 2;
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        commit(zoomAt(current.current, current.current.scale * Math.exp(-e.deltaY * 0.01), cx, cy));
      } else if (!fittedRef.current) {
        e.preventDefault();
        const v = current.current;
        commit({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY });
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [commit, current, fittedRef]);

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("[data-stage-nopan]")) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    host.current?.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
    const entries = [...pointers.current.values()];
    if (entries.length === 1) gesture.current = { view: current.current, px: e.clientX, py: e.clientY, id: e.pointerId };
    else if (entries.length === 2) gesture.current = { view: current.current, a: entries[0], b: entries[1], px: 0, py: 0 };
    setPanning(true);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId) || !gesture.current) return;
    pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
    const g = gesture.current;
    const entries = [...pointers.current.values()];
    if (entries.length >= 2 && g.a && g.b) {
      const rect = host.current!.getBoundingClientRect();
      const rel = (p: [number, number]): [number, number] => [p[0] - rect.left - rect.width / 2, p[1] - rect.top - rect.height / 2];
      commit(pinchView(g.view, rel(g.a), rel(g.b), rel(entries[0]), rel(entries[1])));
    } else if (entries.length === 1 && g.id === e.pointerId) {
      commit({ ...g.view, x: g.view.x + (e.clientX - g.px), y: g.view.y + (e.clientY - g.py) });
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    gesture.current = null;
    if (pointers.current.size === 1) {
      const [[id, p]] = [...pointers.current.entries()];
      gesture.current = { view: current.current, px: p[0], py: p[1], id };
    }
    if (pointers.current.size === 0) setPanning(false);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "+" || e.key === "=") commit(zoomAt(current.current, current.current.scale * STEP, 0, 0));
    else if (e.key === "-") commit(zoomAt(current.current, clampZoom(current.current.scale / STEP), 0, 0));
    else if (e.key === "0") setFitted(true);
    else if (e.key === "1") commit({ scale: 1, x: 0, y: 0 });
    else return;
    e.preventDefault();
  };

  const s = shown.scale;
  return (
    <div
      ref={host}
      role="application"
      aria-label={label}
      tabIndex={0}
      data-testid="stage-viewport"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={(e) => {
        if ((e.target as HTMLElement).closest("[data-stage-nopan]")) return;
        if (fitted) commit({ scale: 1, x: 0, y: 0 });
        else setFitted(true);
      }}
      onKeyDown={onKeyDown}
      className={cn(
        "relative touch-none select-none overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/60",
        panning ? "cursor-grabbing" : "cursor-grab",
        className,
      )}
    >
      <div
        data-testid="stage-content"
        style={{
          position: "absolute",
          left: `calc(50% - ${width / 2}px)`,
          top: `calc(50% - ${height / 2}px)`,
          width,
          height,
          transform: `translate(${shown.x}px, ${shown.y}px) scale(${s})`,
          transformOrigin: "center",
          willChange: "transform",
        }}
      >
        {children(s)}
      </div>
    </div>
  );
}
