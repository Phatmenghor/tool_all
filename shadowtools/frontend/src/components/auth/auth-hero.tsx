/** Shared left-side hero of every auth route: two-line headline, one sentence and an optional lightweight feature row. */
import type { LucideIcon } from "lucide-react";

/** Props of AuthHero. */
export interface AuthHeroProps {
  line1: string;
  line2: string;
  text: string;
  features?: { icon: LucideIcon; label: string }[];
}

/** Decorative copy beside the card; hidden below 1024px so the form comes first on small screens. */
export function AuthHero({ line1, line2, text, features }: AuthHeroProps) {
  return (
    <div className="auth-hero">
      <p className="auth-hero-title">
        <span className="block">{line1}</span>
        <span className="auth-hero-accent block">{line2}</span>
      </p>
      <p className="auth-hero-text">{text}</p>
      {features && features.length > 0 && (
        <ul className="auth-hero-features">
          {features.map(({ icon: Icon, label }) => (
            <li key={label}>
              <Icon aria-hidden="true" className="size-[1.125rem] shrink-0" strokeWidth={1.75} />
              <span>{label}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
