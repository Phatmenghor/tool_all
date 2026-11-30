import Link from "next/link";
import { ChevronRight } from "lucide-react";

export function Breadcrumbs({ items }: { items: { name: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((it, i) => (
          <li key={it.name} className="flex items-center gap-1">
            {it.href && i < items.length - 1 ? (
              <Link href={it.href} className="hover:text-primary hover:underline">
                {it.name}
              </Link>
            ) : (
              <span aria-current={i === items.length - 1 ? "page" : undefined} className={i === items.length - 1 ? "font-medium text-foreground" : ""}>
                {it.name}
              </span>
            )}
            {i < items.length - 1 && <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />}
          </li>
        ))}
      </ol>
    </nav>
  );
}
