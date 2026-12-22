/** Catalog icon component (site area). */
import { ALargeSmall, ArrowLeftRight, Dices, Briefcase, Database, Calculator, Clock, Code2, FileText, GraduationCap, Image as ImageIcon, FolderArchive, Music, Palette, QrCode, ShieldCheck, Sparkles, TrendingUp, Type, Video, Wrench, Film, Atom, BarChart3, Building2, Globe, HeartPulse, Kanban, MapPin, Printer, Receipt, Share2, Store, Utensils, Home, Mail, Plug, Scale, Table2, Terminal, LucideIcon } from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  FileText, Image: ImageIcon, FolderArchive, Sparkles, Code2, Calculator, TrendingUp, Type, QrCode, Music, Video, GraduationCap, Briefcase, Database, Clock, ShieldCheck, Palette, ArrowLeftRight, Dices, ALargeSmall, Film, Atom, BarChart3, Building2, Globe, HeartPulse, Kanban, MapPin, Printer, Receipt, Share2, Store, Utensils, Home, Mail, Plug, Scale, Table2, Terminal,
};

export function CatalogIcon({ name, className }: { name?: string | null; className?: string }) {
  const Icon = (name && ICONS[name]) || Wrench;
  return <Icon className={className} strokeWidth={1.85} aria-hidden="true" />;
}
