-- Fix inaccurate text-drawing limitations on non-text privacy image tools.
UPDATE tool_definitions
SET limitations = 'Up to 20 images per run. Removes EXIF (camera, dates, GPS), XMP, IPTC, ICC profiles and comments.'
WHERE slug = 'strip-image-metadata';

UPDATE tool_definitions
SET limitations = 'Up to 20 images per run. Reads EXIF, GPS and image headers locally without modifying your files.'
WHERE slug = 'image-metadata-viewer';

UPDATE tool_definitions
SET limitations = 'Up to 20 images per run. Permanently blurs, pixelates or blacks out the selected area.'
WHERE slug = 'blur-image-region';
