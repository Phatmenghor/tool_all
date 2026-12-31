"use client";

/** Search box with live tool suggestions (arrow keys, Enter, Escape). Submitting opens the full search results. */
import { FormEvent, KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "@/hooks/use-router";
import { Search, X } from "lucide-react";
import { AppButton, AppIconButton, AppInput } from "@/components/custom";
import { ToolIconBadge } from "@/components/site/tool-icon-badge";
import { ROUTES } from "@/constants/app-routes/routes";
import { useI18n } from "@/context/i18n-provider";
import type { ToolSummary } from "@/features/categories";
import { searchPublicTools } from "@/features/categories/services/public-category.service";
import { toolVisual } from "@/lib/tool-visual";
import { cn } from "@/lib/utils";

/** The matching part of a name, marked. */
function highlight(name: string, query: string) {
  const at = name.toLowerCase().indexOf(query.toLowerCase());
  if (at < 0) return name;
  return (
    <>
      {name.slice(0, at)}
      <mark className="rounded-sm bg-transparent text-brandc">{name.slice(at, at + query.length)}</mark>
      {name.slice(at + query.length)}
    </>
  );
}

export function SearchBox({
  placeholder,
  size = "md",
  initial = "",
  autoFocus,
}: {
  placeholder: string;
  size?: "md" | "lg";
  initial?: string;
  autoFocus?: boolean;
}) {
  const router = useRouter();
  const { t, locale } = useI18n();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState(initial);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [result, setResult] = useState<{ query: string; tools: ToolSummary[] } | null>(null);

  const query = q.trim();
  const tools = result && result.query === query ? result.tools : null;
  const expanded = open && query.length >= 2 && tools !== null;

  useEffect(() => {
    if (!open || query.length < 2) return;
    let live = true;
    const timer = setTimeout(() => {
      Promise.resolve(searchPublicTools({ search: query, pageNo: 1, pageSize: 6 }, locale))
        .then((r) => live && setResult({ query, tools: r?.content ?? [] }))
        .catch(() => live && setResult(null));
    }, 220);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [open, query, locale]);

  const showAll = () => router.push(query ? `${ROUTES.PUBLIC.TOOLS}?q=${encodeURIComponent(query)}` : ROUTES.PUBLIC.TOOLS);
  const openTool = (tool: ToolSummary) => {
    setOpen(false);
    router.push(ROUTES.PUBLIC.TOOL(tool.slug));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setOpen(false);
    showAll();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setOpen(false);
      setActive(-1);
    } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && tools?.length) {
      e.preventDefault();
      setOpen(true);
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i + step + tools.length + (i < 0 && step < 0 ? 1 : 0)) % tools.length);
    } else if (e.key === "Enter" && expanded && active >= 0 && tools[active]) {
      e.preventDefault();
      openTool(tools[active]);
    }
  };

  const large = size === "lg";
  return (
    <form
      onSubmit={submit}
      role="search"
      className="relative flex w-full items-center gap-2"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      {/* the whole field, icon and padding included, is a text area: clicking it puts the caret in the input */}
      <div className="relative flex min-w-0 flex-1 cursor-text items-center" onClick={() => inputRef.current?.focus()}>
        <Search
          className={cn("pointer-events-none absolute text-muted-foreground", large ? "left-4 size-5" : "left-3.5 size-[1.125rem]")}
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <AppInput
          ref={inputRef}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          aria-label={placeholder}
          role="combobox"
          data-search=""
          aria-expanded={expanded}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={expanded && active >= 0 ? `${listId}-${active}` : undefined}
          autoComplete="off"
          enterKeyHint="search"
          autoFocus={autoFocus}
          maxLength={100}
          className={cn(
            "cursor-text rounded-full pr-12",
            large ? "dn-search-lg h-[3.5rem] pl-12 text-base shadow-md md:h-16 md:text-lg" : "h-11 pl-11 text-sm",
          )}
        />
        {q && (
          <AppIconButton
            bare
            label={t("category.clearSearch")}
            onClick={() => {
              setQ("");
              setActive(-1);
              inputRef.current?.focus();
            }}
            className="absolute right-2 flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground coarse:right-1 coarse:size-[var(--touch-target)]"
          >
            <X className="size-4" />
          </AppIconButton>
        )}
      </div>
      {large && (
        <AppButton type="submit" size="lg" className="dn-search-lg h-[3.5rem] shrink-0 rounded-full px-5 text-base sm:px-7 md:h-16">
          {t("common.search")}
        </AppButton>
      )}
      <div
        id={listId}
        role="listbox"
        aria-label={t("searchSuggest.label")}
        hidden={!expanded}
        className="absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-popover border border-border bg-popover p-1.5 text-left shadow-xl"
      >
        {tools?.map((tool, i) => (
          <div
            key={tool.id}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={i === active}
            tabIndex={-1}
            onMouseEnter={() => setActive(i)}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => openTool(tool)}
            className="flex min-h-12 items-center gap-3 rounded-menu-item px-2.5 py-1.5 aria-selected:bg-selected"
          >
            <ToolIconBadge
              icon={toolVisual(tool.slug).Icon}
              family={tool.slug}
              path={tool.path || tool.categorySlug}
              className="size-9 rounded-lg sm:size-9 [&_svg]:size-5"
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-heading">{highlight(tool.name, query)}</span>
              <span className="block truncate text-xs text-muted-foreground">{tool.subcategoryName || tool.categoryName}</span>
            </span>
          </div>
        ))}
        {tools?.length === 0 && <p className="px-3 py-3 text-sm text-muted-foreground">{t("searchSuggest.empty", { query })}</p>}
      </div>
    </form>
  );
}
