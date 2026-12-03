# ShadowTools — PDF Master Inventory (Baseline Audit)

Total DB rows under `pdf-tools`: **243**

| Code | Name | Slug | Group | Strategy | Engine | Status | Archived | Merged Into | Input | Output | Test Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `pdf_001` | PDF to Word | `pdf-to-word` | Convert PDF | `SERVER_PYTHON` | `pdf-to-word` | `READY` | False | `-` | 1-1 .pdf | `docx` | Tested (pytest + integration) |
| `pdf_003` | PDF to Excel | `pdf-to-excel` | Convert PDF | `SERVER_PYTHON` | `pdf-to-excel` | `READY` | False | `-` | 1-1 .pdf | `xlsx` | Tested (pytest + integration) |
| `pdf_005` | PDF to PowerPoint | `pdf-to-powerpoint` | Convert PDF | `SERVER_PYTHON` | `pdf-to-powerpoint` | `READY` | False | `-` | 1-1 .pdf | `pptx` | Tested (pytest + integration) |
| `pdf_026` | PDF to PNG | `pdf-to-png` | Convert PDF | `SERVER_PYTHON` | `pdf-to-png` | `READY` | False | `-` | 1-1 .pdf | `png|zip` | Tested (pytest + integration) |
| `pdf_007` | PDF to JPG | `pdf-to-jpg` | Convert PDF | `SERVER_PYTHON` | `pdf-to-jpg` | `READY` | False | `-` | 1-1 .pdf | `jpg|zip` | Tested (pytest + integration) |
| `pdf_027` | PDF to WebP | `pdf-to-webp` | Convert PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_028` | PDF to TIFF | `pdf-to-tiff` | Convert PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_029` | PDF to SVG | `pdf-to-svg` | Convert PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_030` | PDF to HTML | `pdf-to-html` | Convert PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_031` | PDF to TXT | `pdf-to-txt` | Convert PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_032` | PDF to CSV | `pdf-to-csv` | Convert PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_033` | PDF to Markdown | `pdf-to-markdown` | Convert PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_034` | PDF to EPUB | `pdf-to-epub` | Convert PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_035` | PDF to RTF | `pdf-to-rtf` | Convert PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_036` | PDF to JSON | `pdf-to-json` | Convert PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_037` | PDF to XML | `pdf-to-xml` | Convert PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_038` | PDF to PDF/A | `pdf-to-pdfa` | Convert PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_040` | PDF to BMP | `pdf-to-bmp` | Convert PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_041` | PDF to GIF | `pdf-to-gif` | Convert PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_039` | PDF to Images | `pdf-to-images` | Convert PDF | `SERVER_PYTHON` | `-` | `PLANNED` | True | `pdf-to-jpg` | options / text | `-` | Not implemented |
| `pdf_002` | Word to PDF | `word-to-pdf` | Convert to PDF | `SERVER_PYTHON` | `word-to-pdf` | `ENGINE_UNAVAILABLE` | False | `-` | 1-1 .docx,.doc | `pdf` | 503 fallback tested; LibreOffice skipped |
| `pdf_004` | Excel to PDF | `excel-to-pdf` | Convert to PDF | `SERVER_PYTHON` | `excel-to-pdf` | `ENGINE_UNAVAILABLE` | False | `-` | 1-1 .xlsx,.xls | `pdf` | 503 fallback tested; LibreOffice skipped |
| `pdf_006` | PowerPoint to PDF | `powerpoint-to-pdf` | Convert to PDF | `SERVER_PYTHON` | `powerpoint-to-pdf` | `ENGINE_UNAVAILABLE` | False | `-` | 1-1 .pptx,.ppt | `pdf` | 503 fallback tested; LibreOffice skipped |
| `pdf_008` | JPG to PDF | `jpg-to-pdf` | Convert to PDF | `SERVER_PYTHON` | `jpg-to-pdf` | `READY` | False | `-` | 1-50 .jpg,.jpeg,.png,.webp | `pdf` | Tested (pytest + integration) |
| `pdf_022` | HTML to PDF | `html-to-pdf` | Convert to PDF | `SERVER_PYTHON` | `html-to-pdf` | `READY` | False | `-` | options / text | `pdf` | Tested (pytest + integration) |
| `pdf_023` | Text to PDF | `text-to-pdf` | Convert to PDF | `SERVER_PYTHON` | `text-to-pdf` | `READY` | False | `-` | options / text | `pdf` | Tested (pytest + integration) |
| `pdf_042` | PNG to PDF | `png-to-pdf` | Convert to PDF | `SERVER_PYTHON` | `png-to-pdf` | `READY` | False | `-` | 1-50 .png | `pdf` | Tested (pytest + integration) |
| `pdf_043` | WebP to PDF | `webp-to-pdf` | Convert to PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_044` | TIFF to PDF | `tiff-to-pdf` | Convert to PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_045` | BMP to PDF | `bmp-to-pdf` | Convert to PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_046` | GIF to PDF | `gif-to-pdf` | Convert to PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_047` | HEIC to PDF | `heic-to-pdf` | Convert to PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_048` | SVG to PDF | `svg-to-pdf` | Convert to PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_049` | CSV to PDF | `csv-to-pdf` | Convert to PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_050` | Markdown to PDF | `markdown-to-pdf` | Convert to PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_051` | EPUB to PDF | `epub-to-pdf` | Convert to PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_052` | RTF to PDF | `rtf-to-pdf` | Convert to PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_053` | ODT to PDF | `odt-to-pdf` | Convert to PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_054` | ODS to PDF | `ods-to-pdf` | Convert to PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_055` | ODP to PDF | `odp-to-pdf` | Convert to PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_009` | Merge PDF | `merge-pdf` | Organize PDF | `SERVER_PYTHON` | `merge-pdf` | `READY` | False | `-` | 2-20 .pdf | `pdf` | Tested (pytest + integration) |
| `pdf_010` | Split PDF | `split-pdf` | Organize PDF | `SERVER_PYTHON` | `split-pdf` | `READY` | False | `-` | 1-1 .pdf | `pdf|zip` | Tested (pytest + integration) |
| `pdf_012` | Rotate PDF | `rotate-pdf` | Organize PDF | `SERVER_PYTHON` | `rotate-pdf` | `READY` | False | `-` | 1-1 .pdf | `pdf` | Tested (pytest + integration) |
| `pdf_018` | Add Page Numbers | `add-page-numbers` | Organize PDF | `SERVER_PYTHON` | `add-page-numbers` | `READY` | False | `-` | 1-1 .pdf | `pdf` | Tested (pytest + integration) |
| `pdf_019` | Extract PDF Pages | `extract-pdf-pages` | Organize PDF | `SERVER_PYTHON` | `extract-pdf-pages` | `READY` | False | `-` | 1-1 .pdf | `pdf` | Tested (pytest + integration) |
| `pdf_020` | Delete PDF Pages | `delete-pdf-pages` | Organize PDF | `SERVER_PYTHON` | `delete-pdf-pages` | `READY` | False | `-` | 1-1 .pdf | `pdf` | Tested (pytest + integration) |
| `pdf_021` | Rearrange PDF Pages | `rearrange-pdf-pages` | Organize PDF | `SERVER_PYTHON` | `rearrange-pdf-pages` | `READY` | False | `-` | 1-1 .pdf | `pdf` | Tested (pytest + integration) |
| `pdf_056` | Organize PDF Pages | `organize-pdf-pages` | Organize PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_057` | Add Blank Pages | `add-blank-pages` | Organize PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_058` | Duplicate PDF Pages | `duplicate-pdf-pages` | Organize PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_059` | Reverse PDF Pages | `reverse-pdf-pages` | Organize PDF | `SERVER_PYTHON` | `reverse-pdf-pages` | `READY` | False | `-` | 1-1 .pdf | `pdf` | Tested (pytest + integration) |
| `pdf_060` | Sort PDF Pages | `sort-pdf-pages` | Organize PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_061` | Crop PDF | `crop-pdf` | Organize PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_062` | Resize PDF Pages | `resize-pdf-pages` | Organize PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_063` | Change PDF Page Size | `change-pdf-page-size` | Organize PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_064` | Add Headers and Footers | `add-headers-and-footers` | Organize PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_065` | Remove Blank Pages | `remove-blank-pages` | Organize PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_066` | Interleave PDF Pages | `interleave-pdf-pages` | Organize PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_015` | Edit PDF | `edit-pdf` | Edit PDF | `SERVER_PYTHON` | `edit-pdf` | `READY` | False | `-` | 1-1 .pdf | `pdf` | Tested (pytest + integration) |
| `pdf_017` | Watermark PDF | `watermark-pdf` | Edit PDF | `SERVER_PYTHON` | `watermark-pdf` | `READY` | False | `-` | 1-1 .pdf | `pdf` | Tested (pytest + integration) |
| `pdf_067` | Edit PDF Text | `edit-pdf-text` | Edit PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_068` | Add Text to PDF | `add-text-to-pdf` | Edit PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_069` | Add Images to PDF | `add-images-to-pdf` | Edit PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_070` | Add Shapes to PDF | `add-shapes-to-pdf` | Edit PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_071` | Draw on PDF | `draw-on-pdf` | Edit PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_072` | Highlight PDF | `highlight-pdf` | Edit PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_073` | Underline PDF Text | `underline-pdf-text` | Edit PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_074` | Strikethrough PDF Text | `strikethrough-pdf-text` | Edit PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_075` | Add Comments to PDF | `add-comments-to-pdf` | Edit PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_076` | Add Sticky Notes | `add-sticky-notes` | Edit PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_077` | Remove Watermark | `remove-watermark` | Edit PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_078` | Add PDF Background | `add-pdf-background` | Edit PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_079` | Change PDF Background Color | `change-pdf-background-color` | Edit PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_080` | Add Links to PDF | `add-links-to-pdf` | Edit PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_081` | Edit PDF Metadata | `edit-pdf-metadata` | Edit PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_082` | Add Stamps to PDF | `add-stamps-to-pdf` | Edit PDF | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_013` | Unlock PDF | `unlock-pdf` | PDF Security | `SERVER_PYTHON` | `unlock-pdf` | `READY` | False | `-` | 1-1 .pdf | `pdf` | Tested (pytest + integration) |
| `pdf_014` | Protect PDF | `protect-pdf` | PDF Security | `SERVER_PYTHON` | `protect-pdf` | `READY` | False | `-` | 1-1 .pdf | `pdf` | Tested (pytest + integration) |
| `pdf_086` | Set PDF Permissions | `set-pdf-permissions` | PDF Security | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_090` | Redact PDF | `redact-pdf` | PDF Security | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_091` | Permanently Remove Sensitive Information | `permanently-remove-sensitive-information` | PDF Security | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_092` | Remove Hidden Information | `remove-hidden-information` | PDF Security | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_093` | PDF Password Strength Checker | `pdf-password-strength-checker` | PDF Security | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_094` | Verify PDF Integrity | `verify-pdf-integrity` | PDF Security | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_083` | Remove PDF Password | `remove-pdf-password` | PDF Security | `SERVER_PYTHON` | `-` | `PLANNED` | True | `unlock-pdf` | options / text | `-` | Not implemented |
| `pdf_084` | Encrypt PDF | `encrypt-pdf` | PDF Security | `SERVER_PYTHON` | `-` | `PLANNED` | True | `protect-pdf` | options / text | `-` | Not implemented |
| `pdf_085` | Decrypt PDF | `decrypt-pdf` | PDF Security | `SERVER_PYTHON` | `-` | `PLANNED` | True | `unlock-pdf` | options / text | `-` | Not implemented |
| `pdf_087` | Restrict PDF Printing | `restrict-pdf-printing` | PDF Security | `SERVER_PYTHON` | `-` | `PLANNED` | True | `set-pdf-permissions` | options / text | `-` | Not implemented |
| `pdf_088` | Restrict PDF Copying | `restrict-pdf-copying` | PDF Security | `SERVER_PYTHON` | `-` | `PLANNED` | True | `set-pdf-permissions` | options / text | `-` | Not implemented |
| `pdf_089` | Restrict PDF Editing | `restrict-pdf-editing` | PDF Security | `SERVER_PYTHON` | `-` | `PLANNED` | True | `set-pdf-permissions` | options / text | `-` | Not implemented |
| `pdf_011` | Compress PDF | `compress-pdf` | Compress & Optimize | `SERVER_PYTHON` | `compress-pdf` | `READY` | False | `-` | 1-1 .pdf | `pdf` | Tested (pytest + integration) |
| `pdf_097` | Flatten PDF | `flatten-pdf` | Compress & Optimize | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_098` | Linearize PDF | `linearize-pdf` | Compress & Optimize | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_099` | Repair PDF | `repair-pdf` | Compress & Optimize | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_100` | Remove Duplicate PDF Objects | `remove-duplicate-pdf-objects` | Compress & Optimize | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_101` | Remove Embedded Images | `remove-embedded-images` | Compress & Optimize | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_102` | Convert PDF to Grayscale | `convert-pdf-to-grayscale` | Compress & Optimize | `SERVER_PYTHON` | `convert-pdf-to-grayscale` | `READY` | False | `-` | 1-1 .pdf | `pdf` | Tested (pytest + integration) |
| `pdf_103` | Convert PDF to Black and White | `convert-pdf-to-black-and-white` | Compress & Optimize | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_104` | Remove PDF Metadata | `remove-pdf-metadata` | Compress & Optimize | `SERVER_PYTHON` | `remove-pdf-metadata` | `READY` | False | `-` | 1-1 .pdf | `pdf` | Tested (pytest + integration) |
| `pdf_105` | Remove Embedded Fonts | `remove-embedded-fonts` | Compress & Optimize | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_095` | Optimize PDF | `optimize-pdf` | Compress & Optimize | `SERVER_PYTHON` | `-` | `PLANNED` | True | `compress-pdf` | options / text | `-` | Not implemented |
| `pdf_096` | Reduce PDF File Size | `reduce-pdf-file-size` | Compress & Optimize | `SERVER_PYTHON` | `-` | `PLANNED` | True | `compress-pdf` | options / text | `-` | Not implemented |
| `pdf_106` | OCR PDF | `ocr-pdf` | OCR & Scanning | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_111` | Scan to PDF | `scan-to-pdf` | OCR & Scanning | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_112` | Detect PDF Document Language | `detect-pdf-document-language` | OCR & Scanning | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_113` | Auto Rotate Scanned Pages | `auto-rotate-scanned-pages` | OCR & Scanning | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_114` | Deskew Scanned PDF | `deskew-scanned-pdf` | OCR & Scanning | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_115` | Remove Scan Noise | `remove-scan-noise` | OCR & Scanning | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_116` | Enhance Scanned PDF | `enhance-scanned-pdf` | OCR & Scanning | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_118` | OCR Selected Pages | `ocr-selected-pages` | OCR & Scanning | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_119` | OCR Selected Region | `ocr-selected-region` | OCR & Scanning | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_120` | OCR to Word | `ocr-to-word` | OCR & Scanning | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_121` | OCR to Excel | `ocr-to-excel` | OCR & Scanning | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_122` | OCR to TXT | `ocr-to-txt` | OCR & Scanning | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_123` | OCR to CSV | `ocr-to-csv` | OCR & Scanning | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_124` | OCR to JSON | `ocr-to-json` | OCR & Scanning | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_125` | OCR Handwriting | `ocr-handwriting` | OCR & Scanning | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_126` | OCR Receipt | `ocr-receipt` | OCR & Scanning | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_127` | OCR Invoice | `ocr-invoice` | OCR & Scanning | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_128` | OCR ID Card | `ocr-id-card` | OCR & Scanning | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_129` | OCR Passport | `ocr-passport` | OCR & Scanning | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_107` | Make PDF Searchable | `make-pdf-searchable` | OCR & Scanning | `SERVER_PYTHON` | `-` | `PLANNED` | True | `ocr-pdf` | options / text | `-` | Not implemented |
| `pdf_108` | Extract Text from PDF | `extract-text-from-pdf` | OCR & Scanning | `SERVER_PYTHON` | `-` | `PLANNED` | True | `extract-pdf-text` | options / text | `-` | Not implemented |
| `pdf_109` | Extract Images from PDF | `extract-images-from-pdf` | OCR & Scanning | `SERVER_PYTHON` | `-` | `PLANNED` | True | `extract-pdf-images` | options / text | `-` | Not implemented |
| `pdf_110` | Extract Tables from PDF | `extract-tables-from-pdf` | OCR & Scanning | `SERVER_PYTHON` | `-` | `PLANNED` | True | `extract-pdf-tables` | options / text | `-` | Not implemented |
| `pdf_117` | Detect Document Orientation | `detect-document-orientation` | OCR & Scanning | `SERVER_PYTHON` | `-` | `PLANNED` | True | `auto-rotate-scanned-pages` | options / text | `-` | Not implemented |
| `pdf_130` | Chat with PDF | `chat-with-pdf` | AI PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_131` | Summarize PDF | `summarize-pdf` | AI PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_132` | Translate PDF | `translate-pdf` | AI PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_133` | Ask Questions About PDF | `ask-questions-about-pdf` | AI PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_134` | Extract Key Information with AI | `extract-key-information-with-ai` | AI PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_135` | Generate PDF Report | `generate-pdf-report` | AI PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_136` | Generate Questions from PDF | `generate-questions-from-pdf` | AI PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_137` | Generate Quiz from PDF | `generate-quiz-from-pdf` | AI PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_138` | Compare Two PDFs with AI | `compare-two-pdfs-with-ai` | AI PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_139` | Detect Changes Between PDFs | `detect-changes-between-pdfs` | AI PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_140` | Explain Complex Documents | `explain-complex-documents` | AI PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_141` | Extract Dates and Deadlines | `extract-dates-and-deadlines` | AI PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_142` | Extract Names and Entities | `extract-names-and-entities` | AI PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_143` | Generate Document Outline | `generate-document-outline` | AI PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_144` | Convert PDF into Study Notes | `convert-pdf-into-study-notes` | AI PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_145` | Generate Flashcards | `generate-flashcards` | AI PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_146` | Identify Important Clauses | `identify-important-clauses` | AI PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_147` | Document Classification | `document-classification` | AI PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_148` | Extract Action Items | `extract-action-items` | AI PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_149` | Generate Executive Summary | `generate-executive-summary` | AI PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_150` | Detect Contradictions | `detect-contradictions` | AI PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_151` | Cross-Document AI Search | `cross-document-ai-search` | AI PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_152` | AI Proofreading | `ai-proofreading` | AI PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_153` | AI Grammar Correction | `ai-grammar-correction` | AI PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_154` | AI Document Rewriting | `ai-document-rewriting` | AI PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_155` | Create PDF Forms | `create-pdf-forms` | PDF Forms | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_156` | Fill PDF Forms | `fill-pdf-forms` | PDF Forms | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_157` | Extract PDF Form Fields | `extract-pdf-form-fields` | PDF Forms | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_158` | Edit PDF Form Fields | `edit-pdf-form-fields` | PDF Forms | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_159` | PDF Form Builder | `pdf-form-builder` | PDF Forms | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_160` | Auto-Fill PDF Forms | `auto-fill-pdf-forms` | PDF Forms | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_161` | Import PDF Form Data | `import-pdf-form-data` | PDF Forms | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_163` | Flatten PDF Forms | `flatten-pdf-forms` | PDF Forms | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_164` | PDF Form Templates | `pdf-form-templates` | PDF Forms | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_165` | Validate PDF Form Fields | `validate-pdf-form-fields` | PDF Forms | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_162` | Export PDF Form Data | `export-pdf-form-data` | PDF Forms | `SERVER_PYTHON` | `-` | `PLANNED` | True | `extract-pdf-form-data` | options / text | `-` | Not implemented |
| `pdf_016` | Sign PDF | `sign-pdf` | PDF Signatures | `SERVER_PYTHON` | `sign-pdf` | `READY` | False | `-` | 1-1 .pdf | `pdf` | Tested (pytest + integration) |
| `pdf_166` | Request Electronic Signature | `request-electronic-signature` | PDF Signatures | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_167` | Verify PDF Signature | `verify-pdf-signature` | PDF Signatures | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_168` | Add Digital Certificate | `add-digital-certificate` | PDF Signatures | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_169` | Validate Digital Certificate | `validate-digital-certificate` | PDF Signatures | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_170` | Add Multiple Signature Fields | `add-multiple-signature-fields` | PDF Signatures | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_171` | Signature Placement Tool | `signature-placement-tool` | PDF Signatures | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_172` | Verify Document Signature Integrity | `verify-document-signature-integrity` | PDF Signatures | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_173` | Extract PDF Text | `extract-pdf-text` | Extract PDF Data | `SERVER_PYTHON` | `extract-pdf-text` | `READY` | False | `-` | 1-1 .pdf | `json` | Tested (pytest + integration) |
| `pdf_174` | Extract PDF Images | `extract-pdf-images` | Extract PDF Data | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_175` | Extract PDF Tables | `extract-pdf-tables` | Extract PDF Data | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_176` | Extract PDF Links | `extract-pdf-links` | Extract PDF Data | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_177` | Extract PDF Annotations | `extract-pdf-annotations` | Extract PDF Data | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_178` | Extract PDF Attachments | `extract-pdf-attachments` | Extract PDF Data | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_179` | Extract PDF Bookmarks | `extract-pdf-bookmarks` | Extract PDF Data | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_181` | Extract PDF Form Data | `extract-pdf-form-data` | Extract PDF Data | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_182` | Extract PDF Fonts | `extract-pdf-fonts` | Extract PDF Data | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_183` | Extract PDF Page Dimensions | `extract-pdf-page-dimensions` | Extract PDF Data | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_184` | Extract PDF Colors | `extract-pdf-colors` | Extract PDF Data | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_185` | Extract PDF Structured Data | `extract-pdf-structured-data` | Extract PDF Data | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_186` | Extract PDF Key-Value Pairs | `extract-pdf-key-value-pairs` | Extract PDF Data | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_180` | Extract PDF Metadata | `extract-pdf-metadata` | Extract PDF Data | `SERVER_PYTHON` | `-` | `PLANNED` | True | `pdf-metadata-viewer` | options / text | `-` | Not implemented |
| `pdf_187` | Export PDF Data to JSON | `export-pdf-data-to-json` | Extract PDF Data | `SERVER_PYTHON` | `-` | `PLANNED` | True | `pdf-to-json` | options / text | `-` | Not implemented |
| `pdf_025` | PDF Comparison | `pdf-comparison` | PDF Comparison | `SERVER_PYTHON` | `pdf-comparison` | `READY` | False | `-` | 2-2 .pdf | `json` | Tested (pytest + integration) |
| `pdf_190` | Compare PDF Metadata | `compare-pdf-metadata` | PDF Comparison | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_188` | Compare PDF Text | `compare-pdf-text` | PDF Comparison | `SERVER_PYTHON` | `-` | `PLANNED` | True | `pdf-comparison` | options / text | `-` | Not implemented |
| `pdf_189` | Compare PDF Pages Visually | `compare-pdf-pages-visually` | PDF Comparison | `SERVER_PYTHON` | `-` | `PLANNED` | True | `pdf-comparison` | options / text | `-` | Not implemented |
| `pdf_191` | Detect Differences Between PDF Versions | `detect-differences-between-pdf-versions` | PDF Comparison | `SERVER_PYTHON` | `-` | `PLANNED` | True | `pdf-comparison` | options / text | `-` | Not implemented |
| `pdf_192` | PDF Reader | `pdf-reader` | PDF Productivity | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_193` | PDF Full-Text Search | `pdf-full-text-search` | PDF Productivity | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_194` | Search and Highlight PDF | `search-and-highlight-pdf` | PDF Productivity | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_195` | Find and Replace PDF Text | `find-and-replace-pdf-text` | PDF Productivity | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_196` | PDF Bookmark Manager | `pdf-bookmark-manager` | PDF Productivity | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_197` | PDF Table of Contents Generator | `pdf-table-of-contents-generator` | PDF Productivity | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_198` | PDF Document Outline | `pdf-document-outline` | PDF Productivity | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_199` | PDF Reading Mode | `pdf-reading-mode` | PDF Productivity | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_200` | PDF Presentation Mode | `pdf-presentation-mode` | PDF Productivity | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_201` | PDF Page Thumbnail Viewer | `pdf-page-thumbnail-viewer` | PDF Productivity | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_202` | Recently Opened PDFs | `recently-opened-pdfs` | PDF Productivity | `SERVER_PYTHON` | `-` | `PLANNED` | True | `-` | options / text | `-` | Not implemented |
| `pdf_203` | Favorite PDF Tools | `favorite-pdf-tools` | PDF Productivity | `SERVER_PYTHON` | `-` | `PLANNED` | True | `-` | options / text | `-` | Not implemented |
| `pdf_204` | PDF Document History | `pdf-document-history` | PDF Productivity | `SERVER_PYTHON` | `-` | `PLANNED` | True | `-` | options / text | `-` | Not implemented |
| `pdf_205` | PDF Processing Presets | `pdf-processing-presets` | PDF Productivity | `SERVER_PYTHON` | `-` | `PLANNED` | True | `-` | options / text | `-` | Not implemented |
| `pdf_206` | Batch Merge PDF | `batch-merge-pdf` | Batch PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | True | `merge-pdf` | options / text | `-` | Not implemented |
| `pdf_207` | Batch Compress PDF | `batch-compress-pdf` | Batch PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | True | `compress-pdf` | options / text | `-` | Not implemented |
| `pdf_208` | Batch Convert PDF | `batch-convert-pdf` | Batch PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | True | `pdf-to-jpg` | options / text | `-` | Not implemented |
| `pdf_209` | Batch OCR PDF | `batch-ocr-pdf` | Batch PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | True | `ocr-pdf` | options / text | `-` | Not implemented |
| `pdf_210` | Batch Watermark PDF | `batch-watermark-pdf` | Batch PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | True | `watermark-pdf` | options / text | `-` | Not implemented |
| `pdf_211` | Batch Rename PDF | `batch-rename-pdf` | Batch PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | True | `-` | options / text | `-` | Not implemented |
| `pdf_212` | Batch Protect PDF | `batch-protect-pdf` | Batch PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | True | `protect-pdf` | options / text | `-` | Not implemented |
| `pdf_213` | Batch Extract PDF Data | `batch-extract-pdf-data` | Batch PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | True | `extract-pdf-text` | options / text | `-` | Not implemented |
| `pdf_214` | Batch Optimize PDF | `batch-optimize-pdf` | Batch PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | True | `compress-pdf` | options / text | `-` | Not implemented |
| `pdf_215` | Batch Remove Metadata | `batch-remove-metadata` | Batch PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | True | `remove-pdf-metadata` | options / text | `-` | Not implemented |
| `pdf_216` | Batch PDF Processing | `batch-pdf-processing` | Batch PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | True | `-` | options / text | `-` | Not implemented |
| `pdf_217` | Batch Download as ZIP | `batch-download-as-zip` | Batch PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | True | `-` | options / text | `-` | Not implemented |
| `pdf_024` | PDF Metadata Viewer | `pdf-metadata-viewer` | Advanced PDF Tools | `SERVER_PYTHON` | `pdf-metadata-viewer` | `READY` | False | `-` | 1-1 .pdf | `json` | Tested (pytest + integration) |
| `pdf_219` | PDF/A Validator | `pdfa-validator` | Advanced PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_220` | PDF Portfolio Creator | `pdf-portfolio-creator` | Advanced PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_221` | PDF Booklet Maker | `pdf-booklet-maker` | Advanced PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_222` | N-up PDF | `n-up-pdf` | Advanced PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_223` | PDF Imposition Tool | `pdf-imposition-tool` | Advanced PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_224` | Split PDF by File Size | `split-pdf-by-file-size` | Advanced PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_225` | Split PDF by Page Count | `split-pdf-by-page-count` | Advanced PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_226` | Split PDF by Bookmarks | `split-pdf-by-bookmarks` | Advanced PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_227` | Split PDF by Text | `split-pdf-by-text` | Advanced PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_228` | PDF Print-Ready Converter | `pdf-print-ready-converter` | Advanced PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_229` | Add Bleed to PDF | `add-bleed-to-pdf` | Advanced PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_230` | Add Margins to PDF | `add-margins-to-pdf` | Advanced PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_231` | QR Code Generator for PDF | `qr-code-generator-for-pdf` | Advanced PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_232` | PDF Page Dimension Analyzer | `pdf-page-dimension-analyzer` | Advanced PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_233` | PDF Font Analyzer | `pdf-font-analyzer` | Advanced PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_235` | PDF Page Count Analyzer | `pdf-page-count-analyzer` | Advanced PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_236` | PDF File Size Analyzer | `pdf-file-size-analyzer` | Advanced PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | False | `-` | options / text | `-` | Not implemented |
| `pdf_218` | PDF/A Converter | `pdfa-converter` | Advanced PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | True | `pdf-to-pdfa` | options / text | `-` | Not implemented |
| `pdf_234` | PDF Information Viewer | `pdf-information-viewer` | Advanced PDF Tools | `SERVER_PYTHON` | `-` | `PLANNED` | True | `pdf-metadata-viewer` | options / text | `-` | Not implemented |
| `pdf_237` | PDF Workflow Automation | `pdf-workflow-automation` | Automation & API | `SERVER_PYTHON` | `-` | `PLANNED` | True | `-` | options / text | `-` | Not implemented |
| `pdf_238` | PDF Processing API | `pdf-processing-api` | Automation & API | `SERVER_PYTHON` | `-` | `PLANNED` | True | `-` | options / text | `-` | Not implemented |
| `pdf_239` | PDF Webhook Notifications | `pdf-webhook-notifications` | Automation & API | `SERVER_PYTHON` | `-` | `PLANNED` | True | `-` | options / text | `-` | Not implemented |
| `pdf_240` | Scheduled PDF Processing | `scheduled-pdf-processing` | Automation & API | `SERVER_PYTHON` | `-` | `PLANNED` | True | `-` | options / text | `-` | Not implemented |
| `pdf_241` | PDF Workflow Templates | `pdf-workflow-templates` | Automation & API | `SERVER_PYTHON` | `-` | `PLANNED` | True | `-` | options / text | `-` | Not implemented |
| `pdf_242` | PDF Processing Job Manager | `pdf-processing-job-manager` | Automation & API | `SERVER_PYTHON` | `-` | `PLANNED` | True | `-` | options / text | `-` | Not implemented |
| `pdf_243` | PDF Processing Queue Manager | `pdf-processing-queue-manager` | Automation & API | `SERVER_PYTHON` | `-` | `PLANNED` | True | `-` | options / text | `-` | Not implemented |
