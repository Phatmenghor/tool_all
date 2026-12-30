-- Remove exact missing tokens while retaining targets supplied by an installation.
UPDATE tool_definitions
SET related_slugs = NULLIF(TRIM(BOTH ',' FROM REGEXP_REPLACE(',' || related_slugs || ',',
    ',[ 	]*pdf-comparison[ 	]*(?=,)', '', 'g')), '')
WHERE slug IN ('pdf-to-word', 'delete-pdf-pages', 'extract-pdf-pages', 'rearrange-pdf-pages',
               'rotate-pdf', 'protect-pdf', 'unlock-pdf', 'sign-pdf')
  AND related_slugs LIKE '%pdf-comparison%'
  AND NOT EXISTS (SELECT 1 FROM tool_definitions t WHERE t.slug = 'pdf-comparison' AND t.is_deleted = FALSE);

UPDATE tool_definitions
SET related_slugs = NULLIF(TRIM(BOTH ',' FROM REGEXP_REPLACE(',' || related_slugs || ',',
    ',[ 	]*html-to-pdf[ 	]*(?=,)', '', 'g')), '')
WHERE slug IN ('pdf-to-word', 'delete-pdf-pages', 'extract-pdf-pages', 'rearrange-pdf-pages',
               'rotate-pdf', 'protect-pdf', 'unlock-pdf', 'sign-pdf')
  AND related_slugs LIKE '%html-to-pdf%'
  AND NOT EXISTS (SELECT 1 FROM tool_definitions t WHERE t.slug = 'html-to-pdf' AND t.is_deleted = FALSE);

UPDATE tool_definitions
SET related_slugs = NULLIF(TRIM(BOTH ',' FROM REGEXP_REPLACE(',' || related_slugs || ',',
    ',[ 	]*text-to-pdf[ 	]*(?=,)', '', 'g')), '')
WHERE slug IN ('pdf-to-word', 'delete-pdf-pages', 'extract-pdf-pages', 'rearrange-pdf-pages',
               'rotate-pdf', 'protect-pdf', 'unlock-pdf', 'sign-pdf')
  AND related_slugs LIKE '%text-to-pdf%'
  AND NOT EXISTS (SELECT 1 FROM tool_definitions t WHERE t.slug = 'text-to-pdf' AND t.is_deleted = FALSE);

UPDATE tool_definitions
SET related_slugs = NULLIF(TRIM(BOTH ',' FROM REGEXP_REPLACE(',' || related_slugs || ',',
    ',[ 	]*pdf-metadata-viewer[ 	]*(?=,)', '', 'g')), '')
WHERE slug IN ('pdf-to-word', 'delete-pdf-pages', 'extract-pdf-pages', 'rearrange-pdf-pages',
               'rotate-pdf', 'protect-pdf', 'unlock-pdf', 'sign-pdf')
  AND related_slugs LIKE '%pdf-metadata-viewer%'
  AND NOT EXISTS (SELECT 1 FROM tool_definitions t WHERE t.slug = 'pdf-metadata-viewer' AND t.is_deleted = FALSE);

UPDATE tool_definitions
SET related_slugs = NULLIF(TRIM(BOTH ',' FROM REGEXP_REPLACE(',' || related_slugs || ',',
    ',[ 	]*edit-pdf[ 	]*(?=,)', '', 'g')), '')
WHERE slug IN ('pdf-to-word', 'delete-pdf-pages', 'extract-pdf-pages', 'rearrange-pdf-pages',
               'rotate-pdf', 'protect-pdf', 'unlock-pdf', 'sign-pdf')
  AND related_slugs LIKE '%edit-pdf%'
  AND NOT EXISTS (SELECT 1 FROM tool_definitions t WHERE t.slug = 'edit-pdf' AND t.is_deleted = FALSE);

-- Replace the original seed text and preserve edited copy.
UPDATE tool_definitions SET limitations = 'Processing runs locally in your browser.'
WHERE slug IN ('aes-gcm-text-encryptor', 'encrypted-file-vault',
               'ssh-keypair-generator', 'totp-2fa-authenticator-helper')
  AND strategy = 'CLIENT_SIDE' AND limitations = 'Text up to 100,000 characters and files up to the upload limit. Passwords are used only to do the work and are never stored. Everything runs on our server with the open-source cryptography library.';

UPDATE tool_translations SET limitations = CASE WHEN locale = 'kh' THEN 'ដំណើរការទាំងអស់ធ្វើឡើងក្នុងកម្មវិធីរុករករបស់អ្នក។' ELSE 'Processing runs locally in your browser.' END
WHERE locale IN ('en', 'kh') AND limitations = 'Text up to 100,000 characters and files up to the upload limit. Passwords are used only to do the work and are never stored. Everything runs on our server with the open-source cryptography library.'
  AND tool_id IN (SELECT id FROM tool_definitions WHERE strategy = 'CLIENT_SIDE'
                  AND slug IN ('aes-gcm-text-encryptor', 'encrypted-file-vault',
               'ssh-keypair-generator', 'totp-2fa-authenticator-helper'));
