-- Move powerpoint-to-images to browser-side execution (CLIENT_SIDE via pptxToImages in shadowtools-frontend).
UPDATE tool_definitions
SET strategy = 'CLIENT_SIDE', engine_code = 'powerpoint-to-images'
WHERE slug = 'powerpoint-to-images';
