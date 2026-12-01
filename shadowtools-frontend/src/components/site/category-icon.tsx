import { Briefcase, Calculator, Clock, Code2, FileText, GraduationCap, Image as ImageIcon, Music, Palette, QrCode, ShieldCheck, Sparkles, TrendingUp, Type, Video, Wrench, LucideIcon } from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  FileText, Image: ImageIcon, Sparkles, Code2, Calculator, TrendingUp, Type, QrCode, Music, Video, GraduationCap, Briefcase, Clock, ShieldCheck, Palette,
};

export function CategoryIcon({ name, className }: { name?: string | null; className?: string }) {
  const Icon = (name && ICONS[name]) || Wrench;
  return <Icon className={className} strokeWidth={1.85} aria-hidden="true" />;
}
