"use client";

/** Hero illustration: one inline SVG (editor, document, image, audio, database, calculator) drawn from theme tokens,
 * so it follows light and dark. Each panel drifts gently; paused off screen and stilled by reduced motion. */
import { useEffect, useRef, useState, type ReactNode } from "react";

/** The colour of the surrounding category tone (brand when there is none). */
const INK = "var(--category-icon, hsl(var(--brand)))";
const WASH = "var(--category-icon-surface, hsl(var(--brand-soft)))";

/** A floating card with soft depth. */
function Panel({ x, y, w, h, tone, delay, children }: PanelProps) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="hero-float" style={{ animationDelay: delay }} data-category-tone={tone}>
        <rect y="10" x="4" width={w - 8} height={h} rx="18" fill="hsl(var(--title))" opacity="0.07" />
        <rect width={w} height={h} rx="18" fill="hsl(var(--card))" stroke="hsl(var(--border))" />
        {children}
      </g>
    </g>
  );
}

interface PanelProps {
  x: number;
  y: number;
  w: number;
  h: number;
  tone: string;
  delay: string;
  children: ReactNode;
}

/** A rounded placeholder line of text. */
const line = (x: number, y: number, w: number, fill = "hsl(var(--muted))") => <rect x={x} y={y} width={w} height="8" rx="4" fill={fill} />;

export function HeroArt({ label }: { label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setPaused(!entry.isIntersecting));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} role="img" aria-label={label} data-paused={paused} className="mx-auto w-full max-w-xl">
      <svg viewBox="0 0 520 420" className="h-auto w-full" aria-hidden="true" focusable="false">
        <ellipse cx="260" cy="210" rx="240" ry="190" fill="hsl(var(--brand-soft))" opacity="0.55" />
        <ellipse cx="260" cy="210" rx="165" ry="130" fill="hsl(var(--brand-soft))" opacity="0.7" />

        {/* developer: code editor */}
        <Panel x={98} y={92} w={300} h={208} tone="developer-tools" delay="0s">
          <path d="M0 38H300" stroke="hsl(var(--border))" />
          {[20, 36, 52].map((cx) => (
            <circle key={cx} cx={cx} cy="19" r="5" fill="hsl(var(--border-strong))" />
          ))}
          <g fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M38 70l-14 13 14 13M58 70l14 13-14 13" />
          </g>
          {line(90, 70, 130, INK)}
          {line(90, 90, 180)}
          {line(44, 118, 96)}
          {line(152, 118, 74, WASH)}
          {line(44, 140, 160)}
          {line(24, 162, 118)}
          <rect x="200" y="160" width="76" height="28" rx="14" fill="hsl(var(--primary))" />
          <path d="M233 168l10 6-10 6z" fill="hsl(var(--primary-foreground))" />
        </Panel>

        {/* documents */}
        <Panel x={346} y={20} w={136} h={158} tone="documents" delay="-2s">
          <path d="M20 20h62l24 24v30H20z" fill={WASH} />
          <path d="M82 20v24h24" fill="none" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
          {line(20, 90, 96, INK)}
          {line(20, 108, 96)}
          {line(20, 126, 68)}
        </Panel>

        {/* images */}
        <Panel x={368} y={212} w={140} h={118} tone="images-design" delay="-4s">
          <rect x="12" y="12" width="116" height="94" rx="10" fill={WASH} />
          <circle cx="98" cy="38" r="11" fill={INK} opacity="0.55" />
          <path d="M12 96l34-40 26 28 18-16 38 32v0a10 10 0 01-10 6H22a10 10 0 01-10-10z" fill={INK} />
        </Panel>

        {/* audio */}
        <Panel x={12} y={256} w={176} h={88} tone="audio-video" delay="-1s">
          <circle cx="36" cy="44" r="20" fill={WASH} />
          <path d="M31 34l15 10-15 10z" fill={INK} />
          <g stroke={INK} strokeWidth="5" strokeLinecap="round">
            <path d="M72 38v12M84 28v32M96 34v20M108 20v48M120 32v24M132 26v36M144 36v16M156 40v8" />
          </g>
        </Panel>

        {/* database */}
        <Panel x={20} y={36} w={116} h={128} tone="files-data" delay="-5s">
          <path d="M28 36v56c0 8 13 14 30 14s30-6 30-14V36" fill={WASH} stroke={INK} strokeWidth="3" />
          <ellipse cx="58" cy="36" rx="30" ry="13" fill="hsl(var(--card))" stroke={INK} strokeWidth="3" />
          <path d="M28 55c0 8 13 14 30 14s30-6 30-14M28 74c0 8 13 14 30 14s30-6 30-14" fill="none" stroke={INK} strokeWidth="3" />
        </Panel>

        {/* calculator */}
        <Panel x={232} y={266} w={112} h={140} tone="calculators-converters" delay="-3s">
          <rect x="14" y="14" width="84" height="30" rx="8" fill={WASH} />
          {line(54, 25, 34, INK)}
          {[58, 84, 110].flatMap((y) =>
            [14, 44, 74].map((x) => (
              <rect key={`${x}-${y}`} x={x} y={y} width="24" height="18" rx="6" fill={x === 74 ? INK : "hsl(var(--muted))"} />
            )),
          )}
        </Panel>
      </svg>
    </div>
  );
}
