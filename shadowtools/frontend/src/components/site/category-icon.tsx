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
  CodeXml,
  Binary,
  Braces,
  Container,
  Fingerprint,
  GitBranch,
  Eye,
  FileJson,
  Gauge,
  KeyRound,
  Link,
  Lock,
  Network,
  Rocket,
  ScrollText,
  Search,
  Server,
  Settings,
  Shuffle,
  Activity,
  LayoutGrid,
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
  CodeXml,
  Binary,
  Braces,
  Container,
  Fingerprint,
  GitBranch,
  Eye,
  FileJson,
  Gauge,
  KeyRound,
  Link,
  Lock,
  Network,
  Rocket,
  ScrollText,
  Search,
  Server,
  Settings,
  Shuffle,
  Activity,
  LayoutGrid,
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

/** Icon of a category node by its stored key (any case, dashes allowed); unknown keys fall back to a grid. */
export function CategoryIcon({ name, className }: { name?: string | null; className?: string }) {
  const Icon = (name && BY_KEY[norm(name)]) || LayoutGrid;
  return <Icon className={className} strokeWidth={1.75} aria-hidden="true" />;
}

/** Colour family of a category path: its top category, except date and time subcategories which have their own colour. */
export function categoryTone(path?: string | null): string | undefined {
  if (!path) return undefined;
  const [top, sub = ""] = path.split("/");
  return /(^|-)(date|time)(-|$)|time-zone|timer/.test(sub) && !sub.startsWith("crypto") && !sub.startsWith("websocket") ? "date-time" : top;
}

/** A decorative icon tile in the colour of its category. */
export function CategoryIconBadge({
  name,
  path,
  className,
  iconClassName = "size-5",
}: {
  name?: string | null;
  path: string;
  className: string;
  iconClassName?: string;
  /** Kept for callers that size the tile themselves. */
  compact?: boolean;
}) {
  return (
    <span aria-hidden="true" className={className} data-category-tone={categoryTone(path)}>
      <CategoryIcon name={name} className={iconClassName} />
    </span>
  );
}
