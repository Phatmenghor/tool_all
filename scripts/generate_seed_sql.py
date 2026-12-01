#!/usr/bin/env python3
"""
Generate idempotent PostgreSQL seed SQL files from catalog/categories.json and catalog/tools.json.
Usage: python scripts/generate_seed_sql.py
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CATALOG_DIR = ROOT / "catalog"
SEEDS_DIR = ROOT / "database" / "seeds"


def sql_str(val: object) -> str:
    if val is None:
        return "NULL"
    s = str(val).replace("'", "''")
    return f"'{s}'"


def sql_bool(val: object, default: bool = False) -> str:
    b = bool(val) if val is not None else default
    return "TRUE" if b else "FALSE"


def sql_int(val: object, default: int = 0) -> str:
    return str(int(val) if val is not None else default)


def generate_categories(categories: list[dict]) -> str:
    lines = [
        "-- Auto-generated from catalog/categories.json by scripts/generate_seed_sql.py",
        "-- Idempotent upsert: inserts new categories and refreshes registry-owned fields.",
        "INSERT INTO tool_categories (",
        "    id, version, created_at, is_deleted, code, name, slug, description, icon,",
        "    sort_order, status, planned_tools, seo_title, seo_description, intro_content",
        ") VALUES",
    ]
    rows = []
    for c in categories:
        rows.append(
            "  ("
            f"gen_random_uuid(), 0, NOW(), FALSE, "
            f"{sql_str(c['id'])}, {sql_str(c['name'])}, {sql_str(c['slug'])}, "
            f"{sql_str(c.get('description'))}, {sql_str(c.get('icon'))}, "
            f"{sql_int(c.get('order'))}, {sql_str(c.get('status', 'PLANNED'))}, "
            f"{sql_int(c.get('plannedTools'))}, {sql_str(c.get('seoTitle'))}, "
            f"{sql_str(c.get('seoDescription'))}, {sql_str(c.get('introContent'))}"
            ")"
        )
    lines.append(",\n".join(rows))
    lines.extend([
        "ON CONFLICT (code) DO UPDATE SET",
        "    name = EXCLUDED.name,",
        "    slug = EXCLUDED.slug,",
        "    icon = EXCLUDED.icon,",
        "    description = EXCLUDED.description,",
        "    sort_order = EXCLUDED.sort_order,",
        "    planned_tools = EXCLUDED.planned_tools,",
        "    updated_at = NOW();",
        "",
    ])
    return "\n".join(lines)


def generate_tools(tools: list[dict]) -> str:
    lines = [
        "-- Auto-generated from catalog/tools.json by scripts/generate_seed_sql.py",
        "-- Idempotent upsert: inserts all tools and refreshes registry-owned fields.",
        "-- Admin-managed fields (status, active, featured, premium, tier, SEO overrides) are preserved on conflict.",
        "INSERT INTO tool_definitions (",
        "    id, version, created_at, is_deleted, code, category_id, name, slug,",
        "    short_description, strategy, engine, tier, premium, status, active,",
        "    featured, sort_order, version_label, limitations, seo_title,",
        "    seo_description, keywords, definition_json, related_slugs, use_count",
        ")",
        "SELECT",
        "    gen_random_uuid(), 0, NOW(), FALSE, v.code, c.id, v.name, v.slug,",
        "    v.short_description, v.strategy, v.engine, v.tier, v.premium, v.status, TRUE,",
        "    v.featured, v.sort_order, v.version_label, v.limitations, v.seo_title,",
        "    v.seo_description, v.keywords, v.definition_json, v.related_slugs, 0",
        "FROM (VALUES",
    ]
    rows = []
    for t in tools:
        related = ",".join(str(r) for r in (t.get("related") or []))
        def_json = json.dumps(t, ensure_ascii=False, separators=(",", ":"))
        rows.append(
            "  ("
            f"{sql_str(t['id'])}, {sql_str(t['categoryId'])}, {sql_str(t['name'])}, {sql_str(t['slug'])}, "
            f"{sql_str(t.get('shortDescription'))}, {sql_str(t['strategy'])}, {sql_str(t.get('engine'))}, "
            f"{sql_str(t.get('tier', 'FREE'))}, {sql_bool(t.get('premium'), False)}, "
            f"{sql_str(t.get('status', 'PLANNED'))}, {sql_bool(t.get('featured'), False)}, "
            f"{sql_int(t.get('sortOrder'))}, {sql_str(t.get('version', '1.0.0'))}, "
            f"{sql_str(t.get('limitations'))}, {sql_str(t.get('seoTitle'))}, "
            f"{sql_str(t.get('seoDescription'))}, {sql_str(t.get('keywords'))}, "
            f"{sql_str(def_json)}, {sql_str(related)}"
            ")"
        )
    lines.append(",\n".join(rows))
    lines.extend([
        ") AS v(",
        "    code, category_code, name, slug, short_description, strategy, engine,",
        "    tier, premium, status, featured, sort_order, version_label, limitations,",
        "    seo_title, seo_description, keywords, definition_json, related_slugs",
        ")",
        "JOIN tool_categories c ON c.code = v.category_code",
        "ON CONFLICT (code) DO UPDATE SET",
        "    category_id = EXCLUDED.category_id,",
        "    name = EXCLUDED.name,",
        "    slug = EXCLUDED.slug,",
        "    short_description = EXCLUDED.short_description,",
        "    strategy = EXCLUDED.strategy,",
        "    engine = EXCLUDED.engine,",
        "    sort_order = EXCLUDED.sort_order,",
        "    version_label = EXCLUDED.version_label,",
        "    limitations = EXCLUDED.limitations,",
        "    keywords = EXCLUDED.keywords,",
        "    related_slugs = EXCLUDED.related_slugs,",
        "    definition_json = EXCLUDED.definition_json,",
        "    updated_at = NOW();",
        "",
    ])
    return "\n".join(lines)


def main() -> None:
    SEEDS_DIR.mkdir(parents=True, exist_ok=True)
    categories = json.loads((CATALOG_DIR / "categories.json").read_text(encoding="utf-8"))
    tools = json.loads((CATALOG_DIR / "tools.json").read_text(encoding="utf-8"))

    (SEEDS_DIR / "001_seed_categories.sql").write_text(generate_categories(categories), encoding="utf-8")
    (SEEDS_DIR / "002_seed_tools.sql").write_text(generate_tools(tools), encoding="utf-8")
    print(f"Generated 001_seed_categories.sql ({len(categories)} categories) and 002_seed_tools.sql ({len(tools)} tools).")


if __name__ == "__main__":
    main()
