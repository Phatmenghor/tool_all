/** Category icon component (site area). */
import {
  ALargeSmall,
  ArrowLeftRight,
  Dices,
  Briefcase,
  Database,
  Calculator,
  Clock,
  Code2,
  FileText,
  GraduationCap,
  Image as ImageIcon,
  FolderArchive,
  Music,
  Palette,
  QrCode,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Type,
  Video,
  Wrench,
  Film,
  Atom,
  BarChart3,
  Building2,
  Globe,
  HeartPulse,
  Kanban,
  MapPin,
  Printer,
  Receipt,
  Share2,
  Store,
  Utensils,
  Home,
  Mail,
  Plug,
  Scale,
  Table2,
  Terminal,
  LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  FileText,
  Image: ImageIcon,
  FolderArchive,
  Sparkles,
  Code2,
  Calculator,
  TrendingUp,
  Type,
  QrCode,
  Music,
  Video,
  GraduationCap,
  Briefcase,
  Database,
  Clock,
  ShieldCheck,
  Palette,
  ArrowLeftRight,
  Dices,
  ALargeSmall,
  Film,
  Atom,
  BarChart3,
  Building2,
  Globe,
  HeartPulse,
  Kanban,
  MapPin,
  Printer,
  Receipt,
  Share2,
  Store,
  Utensils,
  Home,
  Mail,
  Plug,
  Scale,
  Table2,
  Terminal,
};

const norm = (n: string) => n.toLowerCase().replace(/[^a-z0-9]/g, "");
const ALIASES: Record<string, LucideIcon> = {
  code: Code2,
  file: FileText,
  folder: FolderArchive,
  archive: FolderArchive,
  converter: ArrowLeftRight,
  audio: Music,
  shield: ShieldCheck,
  security: ShieldCheck,
};
const BY_KEY: Record<string, LucideIcon> = Object.fromEntries([
  ...Object.entries(ICONS).map(([k, v]) => [norm(k), v] as const),
  ...Object.entries(ALIASES),
]);

/** Icon keys the admin icon picker offers (the names stored in the database). */
export const CATEGORY_ICON_NAMES: readonly string[] = Object.keys(ICONS);

/** Icon of a category node by its stored key (any case, dashes allowed); unknown keys fall back to a wrench. */
export function CategoryIcon({ name, className }: { name?: string | null; className?: string }) {
  const Icon = (name && BY_KEY[norm(name)]) || Wrench;
  return <Icon className={className} strokeWidth={1.85} aria-hidden="true" />;
}

/** A decorative icon tile whose light color follows the top-level category in its path. */
export function CategoryIconBadge({
  name,
  path,
  className,
  iconClassName = "size-5",
  compact = false,
}: {
  name?: string | null;
  path: string;
  className: string;
  iconClassName?: string;
  compact?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={compact ? className : `${className} light:size-11`}
      data-category-tone={path.split("/", 1)[0]}
    >
      <CategoryIcon name={name} className={compact ? iconClassName : `${iconClassName} light:size-6`} />
    </span>
  );
}
