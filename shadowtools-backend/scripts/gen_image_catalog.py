#!/usr/bin/env python3
"""Generates shadowtools-backend/src/main/resources/catalog/image-tools.json (60 tools, en + kh)."""
import json, sys

JPEG, PNG, WEBP, BMP, TIFF, GIF = [".jpg", ".jpeg"], [".png"], [".webp"], [".bmp"], [".tif", ".tiff"], [".gif"]
HEIC, SVG, ICO = [".heic", ".heif"], [".svg"], [".ico"]
RASTER = JPEG + PNG + WEBP + BMP + TIFF + GIF
WEB = JPEG + PNG + WEBP


def sel(name, label, default, choices, **kw):
    return {"name": name, "label": label, "type": "select", "default": default, "options": [{"value": v, "label": l} for v, l in choices], **kw}


def num(name, label, default, lo, hi, required=False):
    o = {"name": name, "label": label, "type": "number", "min": lo, "max": hi}
    if default is not None:
        o["default"] = default
    if required:
        o["required"] = True
    return o


def boolean(name, label, default=False):
    return {"name": name, "label": label, "type": "boolean", "default": default}


def color(name, label, default):
    return {"name": name, "label": label, "type": "color", "default": default}


def text(name, label, required=False, default=None, area=False):
    o = {"name": name, "label": label, "type": "textarea" if area else "text", "required": required}
    if default is not None:
        o["default"] = default
    return o


Q = lambda d=90: num("quality", "Quality (1-100)", d, 1, 100)
BG = lambda: color("background", "Background colour for transparent areas", "#ffffff")
FRAMES = lambda: sel("frames", "Animated or multi-page files", "first", [("first", "First frame only"), ("all", "Every frame (ZIP)")])
STRENGTH = lambda: num("strength", "Strength (%)", 100, 0, 100)
FMT = lambda: sel("format", "Save as", "keep", [("keep", "Same as original"), ("jpg", "JPG"), ("png", "PNG"), ("webp", "WebP")])
MAXW = lambda: num("max_width", "Shrink to a maximum width (px, optional)", None, 16, 20000)
POS = [("center", "Centre"), ("top-left", "Top left"), ("top-center", "Top centre"), ("top-right", "Top right"), ("bottom-left", "Bottom left"), ("bottom-center", "Bottom centre"), ("bottom-right", "Bottom right")]

LIM = {
    "convert": "Up to 20 images per run. Animated images use their first frame unless you choose to keep every frame.",
    "compress": "Up to 20 images per run. Metadata such as camera details is removed to save space.",
    "geometry": "Large images are limited to about 60 megapixels. Output keeps the original format unless you change it.",
    "filters": "Up to 20 images per run. Transparency is kept for PNG and WebP.",
    "privacy": "Text drawing supports Latin, Greek and Cyrillic letters. Khmer, Chinese and other scripts may not draw correctly.",
    "compose": "Large images are limited to about 60 megapixels per image.",
}

# slug, group, en name, kh name, en desc, kh desc, files(label, accept, min, max) or None, options, output
T = []


def add(slug, group, en, kh, den, dkh, files, options, output, limits=None):
    T.append(dict(slug=slug, group=group, en=en, kh=kh, den=den, dkh=dkh, files=files, options=options, output=output, limits=limits))


def conv(slug, src, dst, src_kh, dst_kh, accept, options, output, extra_en="", extra_kh=""):
    add(slug, "convert", f"{src} to {dst}", f"បំលែង {src} ទៅជា {dst}",
        f"Convert {src} images to {dst} in seconds.{extra_en}", f"បំលែងរូបភាព {src} ទៅជា {dst} យ៉ាងលឿន។{extra_kh}",
        (f"{src} images", accept, 1, 20), options, output)


# ---------------------------------------------------------------- Convert (20)
conv("jpg-to-png", "JPG", "PNG", "JPG", "PNG", JPEG, [], "png|zip")
conv("png-to-jpg", "PNG", "JPG", "PNG", "JPG", PNG, [Q(90), BG()], "jpg|zip", " Transparent areas are filled with a colour you choose.", " តំបន់ថ្លាត្រូវបានបំពេញដោយពណ៌ដែលអ្នកជ្រើស។")
conv("webp-to-png", "WebP", "PNG", "WebP", "PNG", WEBP, [FRAMES()], "png|zip")
conv("png-to-webp", "PNG", "WebP", "PNG", "WebP", PNG, [Q(85), boolean("lossless", "Lossless (larger file, exact pixels)")], "webp|zip", " Smaller files, great for websites.", " ឯកសារតូចជាង សមស្រប់គេហទំព័រ។")
conv("webp-to-jpg", "WebP", "JPG", "WebP", "JPG", WEBP, [Q(90), BG(), FRAMES()], "jpg|zip")
conv("jpg-to-webp", "JPG", "WebP", "JPG", "WebP", JPEG, [Q(85), boolean("lossless", "Lossless (larger file, exact pixels)")], "webp|zip", " Smaller files, great for websites.", " ឯកសារតូចជាង សមស្រប់គេហទំព័រ។")
conv("bmp-to-png", "BMP", "PNG", "BMP", "PNG", BMP, [], "png|zip")
conv("bmp-to-jpg", "BMP", "JPG", "BMP", "JPG", BMP, [Q(90)], "jpg|zip")
conv("tiff-to-png", "TIFF", "PNG", "TIFF", "PNG", TIFF, [FRAMES()], "png|zip")
conv("tiff-to-jpg", "TIFF", "JPG", "TIFF", "JPG", TIFF, [Q(90), BG(), FRAMES()], "jpg|zip")
conv("gif-to-png", "GIF", "PNG", "GIF", "PNG", GIF, [FRAMES()], "png|zip")
conv("gif-to-jpg", "GIF", "JPG", "GIF", "JPG", GIF, [Q(90), BG(), FRAMES()], "jpg|zip")
conv("heic-to-jpg", "HEIC", "JPG", "HEIC", "JPG", HEIC, [Q(92)], "jpg|zip", " Works with iPhone photos.", " ប្រើបានជាមួយរូបថត iPhone។")
conv("heic-to-png", "HEIC", "PNG", "HEIC", "PNG", HEIC, [], "png|zip", " Works with iPhone photos.", " ប្រើបានជាមួយរូបថត iPhone។")
add("svg-to-png", "convert", "SVG to PNG", "បំលែង SVG ទៅជា PNG", "Turn an SVG vector graphic into a PNG image at the size you need.", "បំលែងរូបភាព SVG ទៅជា PNG តាមទំហំដែលអ្នកត្រូវការ។",
    ("SVG files", SVG, 1, 20), [num("width", "Output width (px)", 1024, 16, 4096)], "png|zip")
add("svg-to-jpg", "convert", "SVG to JPG", "បំលែង SVG ទៅជា JPG", "Turn an SVG vector graphic into a JPG image at the size you need.", "បំលែងរូបភាព SVG ទៅជា JPG តាមទំហំដែលអ្នកត្រូវការ។",
    ("SVG files", SVG, 1, 20), [num("width", "Output width (px)", 1024, 16, 4096), Q(92), BG()], "jpg|zip")
add("ico-converter", "convert", "ICO Converter", "បំលែងរូបភាពទៅជា ICO", "Make a Windows icon (.ico) from a JPG, PNG, WebP or other image.", "បង្កើតរូបតំណាង Windows (.ico) ពីរូបភាព JPG, PNG, WebP ឬប្រភេទផ្សេងទៀត។",
    ("Images", RASTER, 1, 20), [sel("sizes", "Icon sizes", "web", [("web", "Web (16, 32, 48)"), ("classic", "All classic sizes (16 to 256)"), ("small", "Small (16, 32)"), ("large", "Large (256)")])], "ico|zip")
add("ico-to-png", "convert", "ICO to PNG", "បំលែង ICO ទៅជា PNG", "Open a .ico icon file and save it as a PNG image.", "បើកឯកសាររូបតំណាង .ico ហើយរក្សាទុកជារូបភាព PNG។",
    ("ICO files", ICO, 1, 20), [sel("size", "Size to save", "largest", [("largest", "Largest"), ("16", "16 px"), ("32", "32 px"), ("48", "48 px"), ("64", "64 px"), ("128", "128 px"), ("256", "256 px")]),
                                boolean("all_sizes", "Save every size in the icon (ZIP)")], "png|zip")
add("image-to-base64", "convert", "Image to Base64", "បំលែងរូបភាពទៅជា Base64", "Turn an image into Base64 text you can paste into code, CSS or HTML.", "បំលែងរូបភាពទៅជាអក្សរ Base64 ដែលអាចបិទភ្ជាប់ក្នុងកូដ CSS ឬ HTML។",
    ("Image", RASTER, 1, 1), [sel("style", "Output style", "data_uri", [("data_uri", "Data URI"), ("raw", "Plain Base64"), ("css", "CSS background"), ("html", "HTML img tag")])], "txt")
add("base64-to-image", "convert", "Base64 to Image", "បំលែង Base64 ទៅជារូបភាព", "Paste Base64 text or a data URI and get the image file back.", "បិទភ្ជាប់អក្សរ Base64 ឬ Data URI ហើយទទួលបានឯកសាររូបភាពវិញ។",
    None, [text("data", "Base64 text or data URI", required=True, area=True), sel("format", "Save as", "keep", [("keep", "Same as original"), ("jpg", "JPG"), ("png", "PNG"), ("webp", "WebP")])], "png|jpg|webp|gif",
    "Text up to about 2 MB. The result must be a real image, otherwise it is rejected.")

# ---------------------------------------------------------------- Compress (5)
add("compress-image", "compress", "Compress Image", "បង្រួមទំហំរូបភាព", "Make JPG, PNG and WebP images smaller while keeping them sharp.", "បង្រួមទំហំរូបភាព JPG PNG និង WebP ឱ្យតូចជាងមុន ខណៈរក្សាភាពច្បាស់។",
    ("Images", WEB, 1, 20), [Q(75), MAXW(), FMT()], "jpg|png|webp|zip")
add("compress-jpg", "compress", "Compress JPG", "បង្រួមទំហំ JPG", "Shrink JPG photos for email and websites. Optionally aim for a target size in KB.", "បង្រួមរូបថត JPG សម្រាប់អ៊ីមែល និងគេហទំព័រ។ អាចកំណត់ទំហំគោលដៅជា KB។",
    ("JPG images", JPEG, 1, 20), [Q(75), num("target_kb", "Target size per image (KB, optional)", None, 5, 50000), MAXW(), boolean("progressive", "Progressive JPG (loads gradually)", True)], "jpg|zip")
add("compress-png", "compress", "Compress PNG", "បង្រួមទំហំ PNG", "Reduce PNG file size by using fewer colours, with transparency kept.", "បង្រួមទំហំ PNG ដោយប្រើពណ៌តិចជាងមុន ហើយរក្សាតំបន់ថ្លា។",
    ("PNG images", PNG, 1, 20), [sel("colors", "Colours", "256", [("lossless", "Lossless (smallest saving)"), ("256", "256 colours"), ("128", "128 colours"), ("64", "64 colours"), ("32", "32 colours")]), MAXW()], "png|zip")
add("compress-webp", "compress", "Compress WebP", "បង្រួមទំហំ WebP", "Make WebP images smaller with adjustable quality.", "បង្រួមទំហំរូបភាព WebP ដោយអាចកែគុណភាព។",
    ("WebP images", WEBP, 1, 20), [Q(75), boolean("lossless", "Lossless"), MAXW()], "webp|zip")
add("optimize-image-for-web", "compress", "Optimize Image for Web", "បង្កើនប្រសិទ្ធភាពរូបភាពសម្រាប់គេហទំព័រ", "Resize and compress photos so your web pages load fast.", "កែទំហំ និងបង្រួមរូបថត ដើម្បីឱ្យគេហទំព័រផ្ទុកបានលឿន។",
    ("Images", RASTER, 1, 20), [sel("format", "Format", "webp", [("webp", "WebP (smallest)"), ("jpg", "JPG"), ("png", "PNG"), ("keep", "Same as original")]), Q(80), num("max_width", "Maximum width (px)", 1920, 16, 20000)], "webp|jpg|png|zip")

# ---------------------------------------------------------------- Geometry (11)
RESIZE_OPTS = lambda: [sel("mode", "Resize by", "pixels", [("pixels", "Pixels"), ("percent", "Percent")]), num("width", "Width (px)", 1024, 1, 20000), num("height", "Height (px)", None, 1, 20000),
                       boolean("keep_aspect", "Keep the original proportions", True), num("percent", "Percent (when resizing by percent)", 50, 1, 1000), boolean("no_upscale", "Never make an image bigger")]
add("resize-image", "geometry", "Resize Image", "ប្តូរទំហំរូបភាព", "Change the width and height of an image by pixels or percent.", "ប្តូរទទឹង និងកម្ពស់នៃរូបភាព ជាភីកសែល ឬភាគរយ។",
    ("Image", RASTER, 1, 1), RESIZE_OPTS(), "jpg|png|webp|gif|bmp|tiff")
add("bulk-resize-images", "geometry", "Bulk Resize Images", "ប្តូរទំហំរូបភាពច្រើនក្នុងពេលតែមួយ", "Resize up to 50 images at once and download them as a ZIP.", "ប្តូរទំហំរូបភាពរហូតដល់ទៅ ៥០ ក្នុងពេលតែមួយ ហើយទាញយកជា ZIP។",
    ("Images", RASTER, 1, 50), RESIZE_OPTS(), "zip")
add("crop-image", "geometry", "Crop Image", "កាត់រូបភាព", "Cut out the part of an image you want to keep.", "កាត់យកផ្នែកនៃរូបភាពដែលអ្នកចង់រក្សា។",
    ("Image", RASTER, 1, 1), [sel("unit", "Measure in", "percent", [("percent", "Percent"), ("pixels", "Pixels")]), num("x", "Left edge", 10, 0, 100000), num("y", "Top edge", 10, 0, 100000),
                              num("width", "Crop width", 80, 0.01, 100000), num("height", "Crop height", 80, 0.01, 100000)], "jpg|png|webp|gif|bmp|tiff")
add("aspect-ratio-cropper", "geometry", "Aspect Ratio Cropper", "កាត់រូបភាពតាមសមាមាត្រ", "Crop images to 1:1, 4:3, 16:9 and other common shapes.", "កាត់រូបភាពតាមសមាមាត្រដូចជា 1:1, 4:3, 16:9 និងផ្សេងទៀត។",
    ("Images", RASTER, 1, 20), [sel("ratio", "Aspect ratio", "1:1", [(r, r) for r in ("1:1", "4:3", "3:4", "16:9", "9:16", "4:5", "5:4", "3:2", "2:3")]),
                                sel("anchor", "Keep this part", "center", [("center", "Centre"), ("top", "Top"), ("bottom", "Bottom"), ("left", "Left"), ("right", "Right")])], "zip")
add("rotate-image", "geometry", "Rotate Image", "បង្វិលរូបភាព", "Turn images clockwise by 90 degrees or any angle you choose.", "បង្វិលរូបភាពតាមទិសទ្រនិចនាឡិកា ៩០ ដឺក្រេ ឬមុំណាមួយ។",
    ("Images", RASTER, 1, 20), [num("angle", "Angle (degrees, clockwise)", 90, -360, 360), color("background", "Fill colour for empty corners", "#ffffff"), boolean("transparent", "Use transparent corners")], "zip")
add("flip-image", "geometry", "Flip Image", "ត្រឡប់រូបភាព", "Mirror an image left to right or top to bottom.", "ត្រឡប់រូបភាពពីឆ្វេងទៅស្តាំ ឬពីលើចុះក្រោម។",
    ("Images", RASTER, 1, 20), [sel("direction", "Direction", "horizontal", [("horizontal", "Left to right"), ("vertical", "Top to bottom"), ("both", "Both")])], "zip")
add("auto-orient-image", "geometry", "Auto Orient Image", "កែទិសដៅរូបភាពដោយស្វ័យប្រវត្តិ", "Fix photos that appear sideways by using the rotation saved by the camera.", "កែរូបថតដែលបង្ហាញផ្អៀង ដោយប្រើទិសដៅដែលកាមេរ៉ាបានរក្សាទុក។",
    ("Photos", RASTER, 1, 20), [], "zip")
add("straighten-image", "geometry", "Straighten Image", "កែរូបភាពទំនេរឱ្យត្រង់", "Level a tilted photo by rotating it a few degrees and trimming the empty corners.", "កែរូបថតដែលទំនេរឱ្យត្រង់ ដោយបង្វិលបន្តិច និងកាត់ជ្រុងទំនេរចោល។",
    ("Images", RASTER, 1, 20), [num("angle", "Tilt to fix (degrees, -45 to 45)", 2, -45, 45), boolean("crop", "Trim the empty corners", True), color("background", "Fill colour for empty corners", "#ffffff"), boolean("transparent", "Use transparent corners")], "zip")
add("add-image-border", "geometry", "Add Image Border", "បន្ថែមស៊ុមរូបភាព", "Add a coloured frame around your image.", "បន្ថែមស៊ុមពណ៌ជុំវិញរូបភាព។",
    ("Images", RASTER, 1, 20), [num("width", "Border width (px)", 20, 1, 1000), color("color", "Border colour", "#000000"), sel("style", "Border position", "outside", [("outside", "Outside (makes image bigger)"), ("inside", "Inside (keeps size)")])], "zip")
add("pad-image-to-square", "geometry", "Pad Image to Square", "បន្ថែមគែមឱ្យរូបភាពទៅជាការ៉េ", "Add space around an image to make it square without cropping.", "បន្ថែមគែមជុំវិញរូបភាពឱ្យទៅជាការ៉េ ដោយមិនកាត់ចោល។",
    ("Images", RASTER, 1, 20), [num("size", "Square size (px, 0 = automatic)", 0, 0, 20000), color("background", "Padding colour", "#ffffff"), boolean("transparent", "Transparent padding")], "zip")
add("trim-image-whitespace", "geometry", "Trim Image Whitespace", "កាត់គែមទំនេរនៃរូបភាព", "Remove empty borders or transparent edges around an image.", "លុបគែមទំនេរ ឬគែមថ្លាជុំវិញរូបភាព។",
    ("Images", RASTER, 1, 20), [num("tolerance", "Tolerance (%)", 10, 0, 100), num("padding", "Keep a margin (px)", 0, 0, 1000)], "zip")

# ---------------------------------------------------------------- Filters (12)
FE = ("Images", RASTER, 1, 20)
add("grayscale-image", "filters", "Grayscale Image", "ប្តូររូបភាពទៅជាពណ៌ប្រផេះ", "Turn colour photos into black and white shades of gray.", "ប្តូររូបថតពណ៌ទៅជាពណ៌ប្រផេះ។", FE, [STRENGTH()], "zip")
add("black-and-white-image", "filters", "Black and White Image", "ប្តូររូបភាពទៅជាខ្មៅ និងស", "Make a pure black-and-white image with an adjustable threshold.", "បង្កើតរូបភាពខ្មៅសសុទ្ធ ដោយអាចកែកម្រិតបាន។", FE,
    [num("threshold", "Threshold (0-255)", 128, 0, 255), sel("dither", "Style", "none", [("none", "Clean cut"), ("dither", "Dotted (dither)")])], "zip")
add("invert-image-colors", "filters", "Invert Image Colors", "បញ្ច្រាសពណ៌រូបភាព", "Swap every colour for its opposite, like a photo negative.", "ប្តូរពណ៌នីមួយៗទៅជាពណ៌ផ្ទុយ ដូចជាហ្វីលអវិជ្ជមាន។", FE, [STRENGTH()], "zip")
add("sepia-filter", "filters", "Sepia Filter", "តម្រងពណ៌ស៊ីពៀ", "Give photos a warm, old-fashioned brown tone.", "ផ្តល់ពណ៌ត្នោតក្តៅបែបបុរាណដល់រូបថត។", FE, [STRENGTH()], "zip")
add("blur-image", "filters", "Blur Image", "ធ្វើឱ្យរូបភាពព្រិល", "Soften a whole image with an adjustable blur.", "ធ្វើឱ្យរូបភាពទាំងមូលស្រទន់ ដោយអាចកែកម្រិតព្រិល។", FE,
    [num("radius", "Blur amount", 5, 0, 100), sel("kind", "Blur type", "gaussian", [("gaussian", "Smooth (Gaussian)"), ("box", "Box")])], "zip")
add("sharpen-image", "filters", "Sharpen Image", "ធ្វើឱ្យរូបភាពកាន់តែច្បាស់", "Bring out edges and fine detail in soft photos.", "ធ្វើឱ្យគែម និងព័ត៌មានលម្អិតក្នុងរូបថតស្រទន់កាន់តែលេចធ្លោ។", FE,
    [num("amount", "Amount (%)", 150, 0, 500), num("radius", "Radius", 2, 0.1, 50), num("threshold", "Threshold", 3, 0, 255)], "zip")
add("adjust-brightness-contrast", "filters", "Adjust Brightness and Contrast", "កែពន្លឺ និងកម្រិតពណ៌ផ្ទុយ", "Make photos lighter, darker, flatter or punchier.", "ធ្វើឱ្យរូបថតភ្លឺជាង ងងឹតជាង ឬមានពណ៌ផ្ទុយខ្លាំងជាងមុន។", FE,
    [num("brightness", "Brightness (-100 to 100)", 0, -100, 100), num("contrast", "Contrast (-100 to 100)", 0, -100, 100)], "zip")
add("adjust-saturation-hue", "filters", "Adjust Saturation and Hue", "កែភាពស្រស់នៃពណ៌ និងស្រមោលពណ៌", "Make colours richer or paler, or shift them around the colour wheel.", "ធ្វើឱ្យពណ៌ស្រស់ជាង ឬស្លេកជាង ឬប្តូរស្រមោលពណ៌។", FE,
    [num("saturation", "Saturation (-100 to 100)", 0, -100, 100), num("hue", "Hue shift (-180 to 180)", 0, -180, 180)], "zip")
add("gamma-correction", "filters", "Gamma Correction", "កែ Gamma រូបភាព", "Lighten or darken the mid-tones without losing highlights.", "ធ្វើឱ្យពណ៌កណ្តាលភ្លឺ ឬងងឹត ដោយមិនបាត់ផ្នែកភ្លឺខ្លាំង។", FE, [num("gamma", "Gamma (0.1 to 5)", 1.0, 0.1, 5)], "zip")
add("pixelate-image", "filters", "Pixelate Image", "ធ្វើឱ្យរូបភាពជាប្លុកភីកសែល", "Turn an image into big blocky pixels.", "ប្តូររូបភាពទៅជាប្លុកភីកសែលធំៗ។", FE, [num("block", "Block size (px)", 12, 2, 500)], "zip")
add("vignette-filter", "filters", "Vignette Filter", "តម្រង Vignette", "Darken the edges of a photo to draw the eye to the centre.", "ធ្វើឱ្យគែមរូបថតងងឹត ដើម្បីទាញការចាប់អារម្មណ៍ទៅកណ្តាល។", FE,
    [num("strength", "Strength (%)", 60, 0, 100), num("size", "Clear centre size (%)", 50, 10, 100)], "zip")
add("duotone-filter", "filters", "Duotone Filter", "តម្រងពណ៌ពីរ (Duotone)", "Recolour a photo using just two colours, one for shadows and one for highlights.", "ដាក់ពណ៌ឡើងវិញលើរូបថតដោយប្រើតែពីរពណ៌ មួយសម្រាប់ស្រមោល មួយសម្រាប់ផ្នែកភ្លឺ។", FE,
    [color("dark", "Shadow colour", "#1b1464"), color("light", "Highlight colour", "#fbc531")], "zip")

# ---------------------------------------------------------------- Text & privacy (5)
add("watermark-image", "privacy", "Watermark Image", "ដាក់ស្លាកទឹកលើរូបភាព", "Stamp your name or brand text on photos, in one place or tiled across the image.", "ដាក់ឈ្មោះ ឬអក្សរម៉ាកយីហោលើរូបថត ក្នុងទីតាំងមួយ ឬរាយពេញរូបភាព។",
    FE, [text("text", "Watermark text", required=True), sel("layout", "Layout", "single", [("single", "One watermark"), ("tile", "Repeat across the image")]), sel("position", "Position", "bottom-right", POS),
         num("size", "Text size (% of image)", 8, 1, 50), num("opacity", "Opacity (%)", 50, 5, 100), color("color", "Colour", "#ffffff"), num("angle", "Angle (degrees)", 0, -180, 180)], "zip", LIM["privacy"])
add("add-text-to-image", "privacy", "Add Text to Image", "បន្ថែមអក្សរលើរូបភាព", "Write a caption or title on top of an image.", "សរសេរចំណងជើង ឬអក្សរពន្យល់នៅលើរូបភាព។",
    FE, [text("text", "Text", required=True, area=True), sel("position", "Position", "bottom-center", POS), num("size", "Text size (% of image height)", 6, 1, 60), color("color", "Text colour", "#ffffff"),
         sel("align", "Alignment", "center", [("left", "Left"), ("center", "Centre"), ("right", "Right")]), boolean("outline", "Add an outline so it is easy to read", True), color("outline_color", "Outline colour", "#000000")], "zip", LIM["privacy"])
add("blur-image-region", "privacy", "Blur Image Region", "លាក់តំបន់នៃរូបភាព", "Hide faces, plates or private details by blurring, pixelating or covering an area.", "លាក់មុខ ស្លាកលេខ ឬព័ត៌មានឯកជន ដោយធ្វើឱ្យព្រិល ជាប្លុកភីកសែល ឬគ្របពណ៌ខ្មៅ។",
    ("Image", RASTER, 1, 1), [num("x", "Left edge (%)", 25, 0, 100), num("y", "Top edge (%)", 25, 0, 100), num("width", "Area width (%)", 50, 0.1, 100), num("height", "Area height (%)", 30, 0.1, 100),
                              sel("style", "Hide with", "blur", [("blur", "Blur"), ("pixelate", "Pixel blocks"), ("black", "Solid black")]), num("strength", "Strength", 30, 1, 100)], "jpg|png|webp|gif|bmp|tiff", LIM["privacy"])
add("strip-image-metadata", "privacy", "Strip Image Metadata", "លុបទិន្នន័យលាក់កំបាំងក្នុងរូបភាព", "Remove GPS location, camera details and other hidden data before you share a photo.", "លុបទីតាំង GPS ព័ត៌មានកាមេរ៉ា និងទិន្នន័យលាក់កំបាំងផ្សេងទៀត មុនចែករំលែករូបថត។",
    FE, [FMT(), Q(95)], "zip")
add("image-metadata-viewer", "privacy", "Image Metadata Viewer", "មើលទិន្នន័យលាក់កំបាំងក្នុងរូបភាព", "See what is hidden inside a photo: size, camera, date and GPS location.", "មើលអ្វីដែលលាក់នៅក្នុងរូបថត៖ ទំហំ កាមេរ៉ា កាលបរិច្ឆេទ និងទីតាំង GPS។",
    ("Image", RASTER, 1, 1), [], "json")

# ---------------------------------------------------------------- Compose & export (7)
OUTFMT = lambda: sel("format", "Save as", "png", [("png", "PNG"), ("jpg", "JPG"), ("webp", "WebP")])
add("merge-images", "compose", "Merge Images", "ដាក់រូបភាពបញ្ចូលគ្នា", "Join several images into one, stacked top to bottom or side by side.", "ភ្ជាប់រូបភាពច្រើនជារូបតែមួយ តម្រៀបពីលើចុះក្រោម ឬជាប់គ្នាពីឆ្វេងទៅស្តាំ។",
    ("Images (2 or more)", RASTER, 2, 30), [sel("direction", "Direction", "vertical", [("vertical", "Top to bottom"), ("horizontal", "Left to right")]), num("gap", "Space between images (px)", 0, 0, 500),
                                           sel("fit", "Sizes", "fit", [("fit", "Match sizes"), ("original", "Keep original sizes")]), color("background", "Background colour", "#ffffff"), boolean("transparent", "Transparent background"), OUTFMT()], "png|jpg|webp")
add("image-collage-maker", "compose", "Image Collage Maker", "បង្កើតរូបភាពបង្គុំ (Collage)", "Arrange several photos in a neat grid collage.", "រៀបរូបថតច្រើនជាក្រឡាចត្រង្គស្អាត។",
    ("Images (2 or more)", RASTER, 2, 30), [num("columns", "Columns (0 = automatic)", 0, 0, 10), num("cell_size", "Cell size (px)", 400, 50, 2000), num("gap", "Space between photos (px)", 10, 0, 200),
                                           sel("mode", "Photo fit", "fill", [("fill", "Fill the cell (crops)"), ("fit", "Fit inside the cell")]), color("background", "Background colour", "#ffffff"), boolean("transparent", "Transparent background"), OUTFMT()], "png|jpg|webp")
add("split-image-grid", "compose", "Split Image Grid", "បំបែករូបភាពជាក្រឡា", "Cut one image into a grid of equal pieces, such as a 3x3 Instagram grid.", "កាត់រូបភាពមួយជាបំណែកស្មើគ្នា ដូចជាក្រឡា 3x3 សម្រាប់ Instagram។",
    ("Image", RASTER, 1, 1), [num("columns", "Columns", 3, 1, 20), num("rows", "Rows", 3, 1, 20), FMT()], "zip")
add("round-image-corners", "compose", "Round Image Corners", "ធ្វើឱ្យជ្រុងរូបភាពមូល", "Round the corners of an image or cut it into a circle, with a transparent background.", "ធ្វើឱ្យជ្រុងរូបភាពមូល ឬកាត់ជារង្វង់ ដោយមានផ្ទៃថ្លា។",
    ("Images", RASTER, 1, 20), [sel("shape", "Shape", "rounded", [("rounded", "Rounded corners"), ("circle", "Circle")]), num("radius", "Corner radius (% of the shorter side)", 20, 0, 50)], "png|zip")
add("change-image-dpi", "compose", "Change Image DPI", "ប្តូរ DPI នៃរូបភាព", "Set the print resolution (DPI) of an image without changing its pixels.", "កំណត់គុណភាពបោះពុម្ព (DPI) នៃរូបភាព ដោយមិនប្តូរចំនួនភីកសែល។",
    ("Images", RASTER, 1, 20), [num("dpi", "DPI", 300, 36, 1200)], "zip")
add("favicon-generator", "compose", "Favicon Generator", "បង្កើត Favicon", "Make every favicon size for your website from a single image, ready to upload.", "បង្កើតទំហំ favicon ទាំងអស់សម្រាប់គេហទំព័រពីរូបភាពតែមួយ ហើយរួចរាល់សម្រាប់ផ្ទុកឡើង។",
    ("Logo or image", RASTER, 1, 1), [boolean("rounded", "Round the corners")], "zip")
add("color-palette-extractor", "compose", "Color Palette Extractor", "ស្រង់ក្រុមពណ៌ពីរូបភាព", "Find the main colours in an image and copy their HEX codes.", "រកពណ៌សំខាន់ៗក្នុងរូបភាព ហើយចម្លងកូដ HEX របស់ពួកវា។",
    ("Image", RASTER, 1, 1), [num("colors", "Number of colours", 6, 2, 16), sel("output", "Result", "json", [("json", "HEX codes (JSON)"), ("png", "Colour swatch image")])], "json|png")

assert len(T) == 60 and len({t["slug"] for t in T}) == 60, len(T)

out = []
for i, t in enumerate(T, 1):
    files = None if t["files"] is None else {"label": t["files"][0], "accept": t["files"][1], "min": t["files"][2], "max": t["files"][3]}
    out.append({
        "code": f"imgt_{i:03d}",
        "slug": t["slug"],
        "categoryCode": "cat_image",
        "name": t["en"],
        "khName": t["kh"],
        "shortDescription": t["den"],
        "khShortDesc": t["dkh"],
        "limitations": t["limits"] or LIM[t["group"]],
        "group": t["group"],
        "strategy": "SERVER_PYTHON",
        "engineCode": t["slug"],
        "status": "READY",
        "sortOrder": i,
        "definition": {"files": files, "options": t["options"], "output": t["output"]},
    })
dest = sys.argv[1]
with open(dest, "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, indent=2)
    f.write("\n")
print("wrote", len(out), dest)
