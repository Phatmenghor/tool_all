-- Idempotent seed for dynamic FAQs (general + pricing pages)
INSERT INTO faqs (id, version, created_at, is_deleted, page_key, question, answer, sort_order, active) VALUES
  ('00000000-0000-0000-0000-00000000f001', 0, CURRENT_TIMESTAMP, FALSE, 'general', 'Do I need an account?', 'No. You can process files without signing in, within the daily limit for anonymous visitors. An account adds history, saved tools and a usage dashboard.', 1, TRUE),
  ('00000000-0000-0000-0000-00000000f002', 0, CURRENT_TIMESTAMP, FALSE, 'general', 'Are my files safe?', 'Files are validated, processed in isolation and deleted automatically shortly after your result is ready. Results can only be downloaded with a secret one-time link.', 2, TRUE),
  ('00000000-0000-0000-0000-00000000f003', 0, CURRENT_TIMESTAMP, FALSE, 'general', 'Which file types are supported?', 'Each tool page lists its formats. PDF tools accept PDF, JPG, PNG, WebP and, where available, Word, Excel and PowerPoint files.', 3, TRUE),
  ('00000000-0000-0000-0000-00000000f004', 0, CURRENT_TIMESTAMP, FALSE, 'general', 'Why is a tool marked Coming soon or Unavailable?', 'Coming soon means the tool is planned and does not process files yet. Unavailable means it needs a component that is not enabled on this server right now.', 4, TRUE),
  ('00000000-0000-0000-0000-00000000f005', 0, CURRENT_TIMESTAMP, FALSE, 'general', 'Can you recover a lost PDF password?', 'No. Unlock PDF only removes protection when you supply the correct password.', 5, TRUE),
  ('00000000-0000-0000-0000-00000000f006', 0, CURRENT_TIMESTAMP, FALSE, 'general', 'How accurate is PDF to Word?', 'Simple, text-based documents convert well. Complex layouts, custom fonts and scanned pages may not. Always review the result.', 6, TRUE),
  ('00000000-0000-0000-0000-00000000f101', 0, CURRENT_TIMESTAMP, FALSE, 'pricing', 'Is the free plan really free?', 'Yes. The free plan has daily limits and shows ads when ad slots are enabled. No card is needed.', 1, TRUE),
  ('00000000-0000-0000-0000-00000000f102', 0, CURRENT_TIMESTAMP, FALSE, 'pricing', 'Can I pay online today?', 'Online checkout is not enabled yet. Pro and Business access is currently granted by our team on request; use the contact page.', 2, TRUE),
  ('00000000-0000-0000-0000-00000000f103', 0, CURRENT_TIMESTAMP, FALSE, 'pricing', 'What happens to my files?', 'Files are processed in isolation and deleted automatically shortly after your result is ready. Results are never public.', 3, TRUE)
ON CONFLICT (page_key, question) DO UPDATE SET
  answer = EXCLUDED.answer,
  sort_order = EXCLUDED.sort_order,
  active = EXCLUDED.active,
  updated_at = NOW();
