-- Auto-generated from catalog/categories.json by scripts/generate_seed_sql.py
-- Idempotent upsert: inserts new categories and refreshes registry-owned fields.
INSERT INTO tool_categories (
    id, version, created_at, is_deleted, code, name, slug, description, icon,
    sort_order, status, planned_tools, seo_title, seo_description, intro_content
) VALUES
  (gen_random_uuid(), 0, NOW(), FALSE, 'cat_pdf', 'PDF Tools', 'pdf-tools', 'Free Online PDF Tools — Merge, Split, Convert & Edit PDFs \', 'FileText', 1, 'ACTIVE', 25, 'Free Online PDF Tools — Merge, Split, Convert & Edit PDFs \', 'PDF Tools on ShadowTools: free online tools that run on our secure servers.', 'PDF is the format people trust for sharing finished documents, which also makes it awkward to change. ShadowTools PDF tools cover the everyday jobs: joining and splitting files, reordering or removing pages, shrinking size for email, adding page numbers or a watermark, protecting or unlocking a file you own, and converting between PDF, images, Word, Excel and PowerPoint. Files are checked, processed in isolation and deleted automatically shortly after your result is ready. Where a conversion cannot be perfect (for example scanned PDFs or complex layouts) the tool page says so before you start.'),
  (gen_random_uuid(), 0, NOW(), FALSE, 'cat_image', 'Image Tools', 'image-tools', 'Online Image Tools — Compress, Resize & Convert Images \', 'Image', 2, 'PLANNED', 25, 'Online Image Tools — Compress, Resize & Convert Images \', 'Image Tools on ShadowTools: planned tools, coming soon.', NULL),
  (gen_random_uuid(), 0, NOW(), FALSE, 'cat_ai', 'AI Tools', 'ai-tools', 'AI Productivity & Document Tools \', 'Sparkles', 3, 'PLANNED', 30, 'AI Productivity & Document Tools \', 'AI Tools on ShadowTools: planned tools, coming soon.', NULL),
  (gen_random_uuid(), 0, NOW(), FALSE, 'cat_dev', 'Developer Tools', 'developer-tools', 'Developer Utilities — JSON, Regex, JWT & Formatters \', 'Code2', 4, 'PLANNED', 35, 'Developer Utilities — JSON, Regex, JWT & Formatters \', 'Developer Tools on ShadowTools: planned tools, coming soon.', NULL),
  (gen_random_uuid(), 0, NOW(), FALSE, 'cat_calc', 'Calculator Tools', 'calculator-tools', 'Online Calculators — Finance, Health, Math & Units \', 'Calculator', 5, 'PLANNED', 25, 'Online Calculators — Finance, Health, Math & Units \', 'Calculator Tools on ShadowTools: planned tools, coming soon.', NULL),
  (gen_random_uuid(), 0, NOW(), FALSE, 'cat_seo', 'SEO & Marketing Tools', 'seo-marketing-tools', 'SEO & Digital Marketing Tools — Meta, Schema & SERP \', 'TrendingUp', 6, 'PLANNED', 20, 'SEO & Digital Marketing Tools — Meta, Schema & SERP \', 'SEO & Marketing Tools on ShadowTools: planned tools, coming soon.', NULL),
  (gen_random_uuid(), 0, NOW(), FALSE, 'cat_text', 'Text Tools', 'text-tools', 'Online Text Tools — Word Counter, Diff, Case & Cleanup \', 'Type', 7, 'PLANNED', 25, 'Online Text Tools — Word Counter, Diff, Case & Cleanup \', 'Text Tools on ShadowTools: planned tools, coming soon.', NULL),
  (gen_random_uuid(), 0, NOW(), FALSE, 'cat_qr', 'QR & Barcode Tools', 'qr-barcode-tools', 'QR Code & Barcode Generator and Scanner Tools \', 'QrCode', 8, 'PLANNED', 12, 'QR Code & Barcode Generator and Scanner Tools \', 'QR & Barcode Tools on ShadowTools: planned tools, coming soon.', NULL),
  (gen_random_uuid(), 0, NOW(), FALSE, 'cat_audio', 'Audio Tools', 'audio-tools', 'Online Audio Tools — Convert, Trim & Normalize Audio \', 'Music', 9, 'PLANNED', 15, 'Online Audio Tools — Convert, Trim & Normalize Audio \', 'Audio Tools on ShadowTools: planned tools, coming soon.', NULL),
  (gen_random_uuid(), 0, NOW(), FALSE, 'cat_video', 'Video Tools', 'video-tools', 'Online Video Tools — Compress, Trim & Convert Video \', 'Video', 10, 'PLANNED', 15, 'Online Video Tools — Compress, Trim & Convert Video \', 'Video Tools on ShadowTools: planned tools, coming soon.', NULL),
  (gen_random_uuid(), 0, NOW(), FALSE, 'cat_edu', 'Education Tools', 'education-tools', 'Education & Study Tools — Flashcards, Citations & GPA \', 'GraduationCap', 11, 'PLANNED', 20, 'Education & Study Tools — Flashcards, Citations & GPA \', 'Education Tools on ShadowTools: planned tools, coming soon.', NULL),
  (gen_random_uuid(), 0, NOW(), FALSE, 'cat_biz', 'Business Tools', 'business-tools', 'Business & Finance Tools — Invoices, Contracts & ROI \', 'Briefcase', 12, 'PLANNED', 20, 'Business & Finance Tools — Invoices, Contracts & ROI \', 'Business Tools on ShadowTools: planned tools, coming soon.', NULL),
  (gen_random_uuid(), 0, NOW(), FALSE, 'cat_datetime', 'Date & Time Tools', 'date-time-tools', 'Date, Timezone & Countdown Calculator Tools \', 'Clock', 13, 'PLANNED', 12, 'Date, Timezone & Countdown Calculator Tools \', 'Date & Time Tools on ShadowTools: planned tools, coming soon.', NULL),
  (gen_random_uuid(), 0, NOW(), FALSE, 'cat_security', 'Security & Privacy Tools', 'security-privacy-tools', 'Security & Privacy Tools — Passwords, Hashes & Encryption \', 'ShieldCheck', 14, 'PLANNED', 15, 'Security & Privacy Tools — Passwords, Hashes & Encryption \', 'Security & Privacy Tools on ShadowTools: planned tools, coming soon.', NULL),
  (gen_random_uuid(), 0, NOW(), FALSE, 'cat_color', 'Color & Design Tools', 'color-design-tools', 'Color & Design Tools — Palettes, Contrast & CSS \', 'Palette', 15, 'PLANNED', 16, 'Color & Design Tools — Palettes, Contrast & CSS \', 'Color & Design Tools on ShadowTools: planned tools, coming soon.', NULL)
ON CONFLICT (code) DO UPDATE SET
    name = EXCLUDED.name,
    slug = EXCLUDED.slug,
    icon = EXCLUDED.icon,
    description = EXCLUDED.description,
    sort_order = EXCLUDED.sort_order,
    planned_tools = EXCLUDED.planned_tools,
    updated_at = NOW();
