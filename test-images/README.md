# Image test files

Ready-made inputs for testing every **Image Tools** tool (60) and every **GIF & Animation** tool
(20) by hand in the browser. All pictures are drawn by
`test-suite/lib/make_test_images.py`, so they are free to share. Rebuild the folder with:

```bash
docker run --rm --user "$(id -u):$(id -g)" -v "$PWD":/w -w /w --entrypoint python shadowtools-worker:latest test-suite/lib/make_test_images.py
```

## How to test

1. Start the services (see `HOW_TO_TEST.md`) and open <http://localhost:4000>.
2. For each row below, open `http://localhost:4000/tools/<tool>`.
3. Drag the file(s) from the folder onto the upload box. Each file is named after its tool.
4. Click **Preview** on the uploaded file. It should open in the preview window.
5. Set the options from the table, then run the tool.
6. On the result, click **Preview** and compare it with *What you should see*. Then **Download** and open the file.
7. Mark the row ✅ or ❌, and write down what went wrong.

Most image tools run in your browser, so they work even with the backend off. `heic-to-jpg`, `heic-to-png` and
`animated-webp-maker` run on the server and need the backend and worker running.

## image-tools/ — Image Tools

| # | Tool (open /tools/…) | File(s) to upload | Options to try | What you should see |
|---|---|---|---|---|
| 1 | `jpg-to-png` | jpg-to-png.jpg | Defaults | A .png of the same size (1200×800). |
| 2 | `png-to-jpg` | png-to-jpg.png | Background: white, then black | Transparent corners become the chosen background colour. |
| 3 | `webp-to-png` | webp-to-png.webp | Frames: first, then all | Animated WebP (6 frames): one PNG, or a ZIP of 6 PNGs. |
| 4 | `webp-to-jpg` | webp-to-jpg.webp | Quality 80 | A .jpg of the same size. |
| 5 | `png-to-webp` | png-to-webp.png | Quality 80, then Lossless | A much smaller .webp; lossless is larger but pixel-exact. |
| 6 | `jpg-to-webp` | jpg-to-webp.jpg | Quality 75 | A smaller .webp, same size. |
| 7 | `bmp-to-png` | bmp-to-png.bmp | Defaults | A .png far smaller than the 1.4 MB BMP. |
| 8 | `bmp-to-jpg` | bmp-to-jpg.bmp | Quality 85 | A small .jpg. |
| 9 | `tiff-to-png` | tiff-to-png.tiff | Frames: first, then all | 3-page TIFF: page 1 only, or a ZIP of 3 PNGs. |
| 10 | `tiff-to-jpg` | tiff-to-jpg.tiff | Frames: all | A ZIP of 3 JPGs, labelled page 1–3. |
| 11 | `gif-to-png` | gif-to-png.gif | Frames: first, then all | 8-frame GIF: one PNG, or a ZIP of 8. |
| 12 | `gif-to-jpg` | gif-to-jpg.gif | Background: white; Frames: all | Transparent GIF: the background is filled with the chosen colour. |
| 13 | `heic-to-jpg` | heic-to-jpg.heic | Quality 90 (runs on the server) | A 1600×1200 .jpg (the iPhone photo format). |
| 14 | `heic-to-png` | heic-to-png.heic | Defaults (runs on the server) | A 1200×900 .png. |
| 15 | `svg-to-png` | svg-to-png.svg | Width 1600 | A sharp 1600×1200 PNG with transparent corners. |
| 16 | `svg-to-jpg` | svg-to-jpg.svg | Width 800, background white | An 800×600 JPG, corners white. |
| 17 | `ico-converter` | ico-converter.png | Sizes 16, 32, 48, 256 | A .ico holding each chosen size. |
| 18 | `ico-to-png` | ico-to-png.ico | Size: largest; then All sizes | One 256×256 PNG, or a ZIP of 6 sizes (16–256). |
| 19 | `image-to-base64` | image-to-base64.png | Style: data URL, then raw | Text starting with data:image/png;base64,… (copy button works). |
| 20 | `base64-to-image` | base64-to-image.txt (open it, copy the text, paste into the tool) | Paste the whole line; Format: PNG | The 96×96 blue 'S' logo. |
| 21 | `compress-image` | compress-image.jpg, compress-image-2.png, compress-image-3.webp (all 3 together) | Quality 70, Max width 1600 | 3 results, each clearly smaller; the 3000 px photo becomes 1600 px wide. |
| 22 | `compress-jpg` | compress-jpg.jpg | Target 300 KB, Progressive on | About 300 KB or less, still sharp. |
| 23 | `compress-png` | compress-png.png | Colours 128 | A much smaller PNG with slight banding. |
| 24 | `compress-webp` | compress-webp.webp | Quality 70 (not lossless) | Large lossless WebP becomes a small lossy one. |
| 25 | `optimize-image-for-web` | optimize-image-for-web.png | Format WebP, Quality 80, Max width 1200 | A 1200×800 WebP, a fraction of the size. |
| 26 | `resize-image` | resize-image.jpg | Width 800 + keep aspect; then Percent 25 | 800×533, then 750×500. |
| 27 | `bulk-resize-images` | bulk-resize-images-1 … -5 (5 files, mixed formats; add all) | Width 600 + keep aspect | 5 results, each 600 px wide; Download all gives a ZIP. |
| 28 | `crop-image` | crop-image.jpg (grid lines every 100 px) | x 200, y 100, width 600, height 400 | 600×400 whose top-left grid label reads 200 / 100. |
| 29 | `aspect-ratio-cropper` | aspect-ratio-cropper.jpg | Ratio 1:1, anchor centre; then 4:5 | 1080×1080 centre crop; then 864×1080. |
| 30 | `rotate-image` | rotate-image.png | Angle 90; then 30 with Transparent | Turned on its side; 30° shows transparent corners. |
| 31 | `flip-image` | flip-image.png | Horizontal, then Vertical | Text mirrored left–right, then upside down. |
| 32 | `auto-orient-image` | auto-orient-image.jpg (stored sideways + EXIF Orientation 6) | Defaults | An upright 800×1200 photo whose file has no orientation flag left. |
| 33 | `straighten-image` | straighten-image.jpg (tilted 7°) | Angle 7, Crop on | The horizon and text are level again, white corners cropped away. |
| 34 | `add-image-border` | add-image-border.jpg | Width 40, colour #2563eb | A blue frame; image grows to 1080×780. |
| 35 | `pad-image-to-square` | pad-image-to-square.jpg (1600×900) | Size 1600, background white; then Transparent | A 1600×1600 square with bars above and below. |
| 36 | `trim-image-whitespace` | trim-image-whitespace.png (logo in a big white margin) | Tolerance 10, Padding 0 | About 300×300: just the logo. |
| 37 | `round-image-corners` | round-image-corners.jpg | Radius 120; then shape Circle | Rounded PNG with transparent corners; then a circle. |
| 38 | `grayscale-image` | grayscale-image.jpg | Strength 100 | Fully grey. |
| 39 | `black-and-white-image` | black-and-white-image.jpg | Threshold 128; then Dither on | Pure black and white; dither gives a dotted look. |
| 40 | `invert-image-colors` | invert-image-colors.png | Strength 100 | Blue sky turns orange, white text turns black. |
| 41 | `sepia-filter` | sepia-filter.jpg | Strength 100 | Warm brown old-photo tone. |
| 42 | `blur-image` | blur-image.jpg (sharp grid) | Radius 8, Gaussian | Grid lines become soft. |
| 43 | `sharpen-image` | sharpen-image.jpg (slightly blurry) | Amount 150, Radius 2 | Text and grid edges visibly crisper. |
| 44 | `adjust-brightness-contrast` | adjust-brightness-contrast.jpg (flat, grey-ish) | Contrast +40, Brightness +10 | Colours pop, sky and hills separate clearly. |
| 45 | `adjust-saturation-hue` | adjust-saturation-hue.jpg | Saturation +50; then Hue 120 | Stronger colours; then shifted (sky goes green/pink). |
| 46 | `gamma-correction` | gamma-correction.jpg (very dark) | Gamma 2.2 | Shadows lift and the scene becomes readable. |
| 47 | `pixelate-image` | pixelate-image.jpg | Block 24 | Big square blocks. |
| 48 | `vignette-filter` | vignette-filter.jpg | Strength 70, Size 60 | Corners darken, centre stays bright. |
| 49 | `duotone-filter` | duotone-filter.jpg | Dark #1e3a8a, Light #fbbf24 | Only blue-to-yellow tones remain. |
| 50 | `watermark-image` | watermark-image.jpg | Text 'SAMPLE', layout Tiled, opacity 30, angle -30 | Faint repeated diagonal 'SAMPLE' across the photo. |
| 51 | `add-text-to-image` | add-text-to-image.jpg | Text 'Hello Shadow', bottom centre, size 72, outline on | Big outlined caption near the bottom. |
| 52 | `blur-image-region` | blur-image-region.jpg (fake licence plate at x 700, y 500, 300×100) | x 700, y 500, width 300, height 100, style Blur | Only the plate is unreadable; the rest stays sharp. |
| 53 | `strip-image-metadata` | strip-image-metadata.jpg (camera, date, GPS) | Defaults | Run the result through Image Metadata Viewer: no camera, date or GPS left. |
| 54 | `image-metadata-viewer` | image-metadata-viewer.jpg | Defaults | Make 'ShadowTools TestCam', Model 'STC-1 Mark II', 2026-12-13 09:30, f/2.8, ISO 200, 35 mm, GPS 11° 33′ 30″ N, 104° 55′ 12″ E, 300 DPI. |
| 55 | `change-image-dpi` | change-image-dpi.jpg (72 DPI) | DPI 300 | Same pixels; metadata viewer now shows 300 DPI. |
| 56 | `merge-images` | merge-images-1 … -3 (add all 3) | Direction horizontal, gap 20; then vertical | One 2440×600 strip (red, green, blue frames in order); vertical gives 800×1840. |
| 57 | `image-collage-maker` | image-collage-maker-1 … -6 (add all 6, mixed shapes) | Columns 3, cell 400, gap 12, mode Cover | A 3×2 collage, every photo filling its cell. |
| 58 | `split-image-grid` | split-image-grid.jpg (tiles numbered 1–9) | Columns 3, Rows 3 | A ZIP of 9 tiles, 300×300 each, numbered 1–9 in order. |
| 59 | `favicon-generator` | favicon-generator.png | Rounded on | A ZIP with favicon.ico, PNG sizes and an HTML snippet. |
| 60 | `color-palette-extractor` | color-palette-extractor.png (5 flat colour bands) | Colours 5 | Exactly #E63946, #F1FAEE, #A8DADC, #457B9D, #1D3557 (±1). |

## gif-animation-tools/ — GIF & Animation

| # | Tool (open /tools/…) | File(s) to upload | Options to try | What you should see |
|---|---|---|---|---|
| 1 | `gif-maker-from-images` | gif-maker-from-images-1 … -5 (add all 5, in order) | FPS 5, loop forever | A looping GIF of the ball moving 1/5 → 5/5. |
| 2 | `animated-webp-maker` | animated-webp-maker-1 … -5 (add all 5) | FPS 5, quality 80 (runs on the server) | An animated .webp with 5 frames. |
| 3 | `gif-optimizer-compressor` | gif-optimizer-compressor.gif (30 frames, many colours, 6 duplicates) | Colours 64, dedupe on, scale 75 | Clearly smaller; duplicate frames merged. |
| 4 | `gif-resizer-cropper` | gif-resizer-cropper.gif (640×480) | Mode resize, width 320; then crop 100,100,300,200 | 320×240 animation; then a 300×200 crop. |
| 5 | `gif-frame-extractor` | gif-frame-extractor.gif (frames numbered 1/10 … 10/10) | Frames: all; then '2,5' | ZIP of 10 PNGs; then just frames 2 and 5. |
| 6 | `gif-speed-fps-changer` | gif-speed-fps-changer.gif (slow, 200 ms/frame) | Speed 2× | Plays twice as fast (100 ms/frame). |
| 7 | `gif-reverse-boomerang-maker` | gif-reverse-boomerang-maker.gif | Mode reverse; then boomerang | Counts 10→1; boomerang goes 1→10→1. |
| 8 | `gif-rotate-flip-editor` | gif-rotate-flip-editor.gif ('TOP ↑' label) | Rotate 90; then flip horizontal | Label on its side; then mirrored. |
| 9 | `gif-loop-delay-editor` | gif-loop-delay-editor.gif (plays once) | Loop forever, delay 300 ms, hold last 1500 ms | Loops forever, slower, pauses on the last frame. |
| 10 | `gif-to-sprite-sheet` | gif-to-sprite-sheet.gif (8 frames, 160×120) | Columns 4, padding 0 | A 640×240 PNG: 4×2 frames in order. |
| 11 | `sprite-sheet-to-gif` | sprite-sheet-to-gif.png (4 columns × 2 rows, 160×120 each) | Columns 4, Rows 2, frames 8, FPS 8 | A smooth 8-frame GIF counting 1/8 → 8/8. |
| 12 | `gif-text-watermark-overlay` | gif-text-watermark-overlay.gif | Text '@shadowtools', bottom right, opacity 70 | Text stays on every frame. |
| 13 | `gif-color-palette-reducer` | gif-color-palette-reducer.gif (rainbow) | Colours 8, dither on; then off | Visible banding; smaller file. |
| 14 | `gif-metadata-frame-inspector` | gif-metadata-frame-inspector.gif | Defaults | 320×240, 6 frames, delays 100/200/300/400/500/1000 ms (2.5 s total), loop count 3. |
| 15 | `gif-background-remover` | gif-background-remover.gif (solid green #00FF00 background) | Source colour, #00FF00, tolerance 20 | Green becomes transparent; the ball stays. |
| 16 | `gif-crop-circle-rounded` | gif-crop-circle-rounded.gif (square) | Shape circle; then rounded radius 40 | Circular animation; then rounded corners. |
| 17 | `gif-border-frame-adder` | gif-border-frame-adder.gif | Width 12, colour #facc15 | Yellow frame on every frame. |
| 18 | `apng-to-gif-converter` | apng-to-gif-converter.apng (animated PNG, transparent) | To GIF, colours 256 | An 8-frame GIF keeping the transparent background. |
| 19 | `animated-loading-spinner-generator` | (no file needed) | Style dots, size 64, colour #2563eb, format GIF | A small looping spinner. |
| 20 | `animated-text-banner-gif-maker` | (no file needed) | Text 'Grand opening', effect scroll | A banner GIF with moving text. |

## negative-tests/ — files that should be refused or handled cleanly

| File | Try it on | Expected |
|---|---|---|
| `empty.png` | any image tool | Refused with a clear message; no crash. |
| `corrupt.jpg` | resize-image, compress-image | A clear "could not read the image" error. |
| `not-an-image.jpg` | grayscale-image | A clear error, not a blank result. |
| `wrong-type.txt` | crop-image | Rejected at upload (wrong file type). |
| `png-named-as.jpg` | jpg-to-png, image-metadata-viewer | Either works (it is a real image) or explains the mismatch. |
| `very-large-9000px.png` | resize-image, compress-image | Works, or hits the size limit with a clear message; the page must not freeze. |
