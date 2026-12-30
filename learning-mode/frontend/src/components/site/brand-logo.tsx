/** The one Learning Mode brand: the S mark (same artwork as public/brand/logo.svg) with the wordmark. */
import { cn } from "@/lib/utils";
import { SITE_NAME } from "@/lib/site";

/** The mark alone. Its three colours are the logo's own and stay the same in light and dark. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="127 128 1000 1000"
      className={cn(
        "size-[2.3125rem] shrink-0 transition-transform duration-200 motion-reduce:transform-none motion-reduce:transition-none md:size-[2.625rem] [a:active_&]:scale-95 [a:hover_&]:scale-105",
        className,
      )}
    >
      <path
        fill="#576bfa"
        d="M408 172H1110L958 371H452Q443 371 437 377L377 435L478 496Q483 500 492 500H870Q936 500 975 549L1077 648Q1121 692 1121 757V840Q1121 884 1097 918L920 785L753 660L367 723L201 601Q133 551 133 480V450Q135 374 182 325L288 221Q338 172 408 172Z"
      />
      <path fill="#220e8c" d="M367 723L753 660L920 785L870 833L432 743Q397 736 367 723Z" />
      <path fill="#0844fc" d="M920 785L1097 918Q1087 935 1074 947L975 1045Q936 1083 870 1083H143L298 884H805Q816 884 824 877Z" />
    </svg>
  );
}

export function BrandLogo({
  className,
  markClassName,
  wordmarkClassName,
}: {
  className?: string;
  markClassName?: string;
  wordmarkClassName?: string;
}) {
  return (
    <span className={cn("brand-logo inline-flex min-w-0 items-center gap-2.5", className)}>
      <BrandMark className={markClassName} />
      <span className={cn("truncate text-xl font-bold tracking-tight text-title", wordmarkClassName)}>{SITE_NAME}</span>
    </span>
  );
}
