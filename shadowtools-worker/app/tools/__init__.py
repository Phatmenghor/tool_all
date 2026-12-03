from __future__ import annotations

from dataclasses import dataclass
from typing import Callable

from . import (
    convert,
    convert_extra,
    edit,
    edit_extra,
    extract_compare_info_advanced as ecia,
    forms_signatures as fs,
    html_text,
    info,
    ocr,
    office,
    organize_extra,
    pages,
    security,
    security_optimize_extra as soe,
    stamp,
)


@dataclass(frozen=True)
class Tool:
    fn: Callable
    needs: str | None = None  # "libreoffice" | "ai"


REGISTRY: dict[str, Tool] = {
    # Convert PDF
    "pdf-to-word": Tool(convert.pdf_to_word),
    "pdf-to-excel": Tool(convert.pdf_to_excel),
    "pdf-to-powerpoint": Tool(convert.pdf_to_powerpoint),
    "pdf-to-png": Tool(convert.pdf_to_png),
    "pdf-to-jpg": Tool(convert.pdf_to_jpg),
    "pdf-to-webp": Tool(convert_extra.pdf_to_webp),
    "pdf-to-tiff": Tool(convert_extra.pdf_to_tiff),
    "pdf-to-svg": Tool(convert_extra.pdf_to_svg),
    "pdf-to-html": Tool(convert_extra.pdf_to_html),
    "pdf-to-txt": Tool(convert_extra.pdf_to_txt),
    "pdf-to-csv": Tool(convert_extra.pdf_to_csv),
    "pdf-to-markdown": Tool(convert_extra.pdf_to_markdown),
    "pdf-to-epub": Tool(convert_extra.pdf_to_epub),
    "pdf-to-rtf": Tool(convert_extra.pdf_to_rtf),
    "pdf-to-json": Tool(convert_extra.pdf_to_json),
    "pdf-to-xml": Tool(convert_extra.pdf_to_xml),
    "pdf-to-pdfa": Tool(convert_extra.pdf_to_pdfa),
    "pdf-to-bmp": Tool(convert_extra.pdf_to_bmp),
    "pdf-to-gif": Tool(convert_extra.pdf_to_gif),

    # Convert to PDF
    "jpg-to-pdf": Tool(convert.jpg_to_pdf),
    "png-to-pdf": Tool(convert.png_to_pdf),
    "webp-to-pdf": Tool(convert_extra.webp_to_pdf),
    "tiff-to-pdf": Tool(convert_extra.tiff_to_pdf),
    "bmp-to-pdf": Tool(convert_extra.bmp_to_pdf),
    "gif-to-pdf": Tool(convert_extra.gif_to_pdf),
    "heic-to-pdf": Tool(convert_extra.heic_to_pdf),
    "svg-to-pdf": Tool(convert_extra.svg_to_pdf),
    "html-to-pdf": Tool(html_text.html_to_pdf),
    "text-to-pdf": Tool(html_text.text_to_pdf),
    "csv-to-pdf": Tool(convert_extra.csv_to_pdf),
    "markdown-to-pdf": Tool(convert_extra.markdown_to_pdf),
    "epub-to-pdf": Tool(convert_extra.epub_to_pdf),
    "rtf-to-pdf": Tool(office.rtf_to_pdf, "libreoffice"),
    "word-to-pdf": Tool(office.word_to_pdf, "libreoffice"),
    "excel-to-pdf": Tool(office.excel_to_pdf, "libreoffice"),
    "powerpoint-to-pdf": Tool(office.powerpoint_to_pdf, "libreoffice"),
    "odt-to-pdf": Tool(office.odt_to_pdf, "libreoffice"),
    "ods-to-pdf": Tool(office.ods_to_pdf, "libreoffice"),
    "odp-to-pdf": Tool(office.odp_to_pdf, "libreoffice"),

    # Organize PDF
    "merge-pdf": Tool(pages.merge),
    "split-pdf": Tool(pages.split),
    "rotate-pdf": Tool(pages.rotate),
    "extract-pdf-pages": Tool(pages.extract),
    "delete-pdf-pages": Tool(pages.delete),
    "rearrange-pdf-pages": Tool(pages.rearrange),
    "reverse-pdf-pages": Tool(pages.reverse),
    "organize-pdf-pages": Tool(organize_extra.organize_pdf_pages),
    "add-blank-pages": Tool(organize_extra.add_blank_pages),
    "duplicate-pdf-pages": Tool(organize_extra.duplicate_pdf_pages),
    "sort-pdf-pages": Tool(organize_extra.sort_pdf_pages),
    "crop-pdf": Tool(organize_extra.crop_pdf),
    "resize-pdf-pages": Tool(organize_extra.resize_pdf_pages),
    "change-pdf-page-size": Tool(organize_extra.change_pdf_page_size),
    "add-page-numbers": Tool(stamp.page_numbers),
    "add-headers-and-footers": Tool(organize_extra.add_headers_and_footers),
    "remove-blank-pages": Tool(organize_extra.remove_blank_pages),
    "interleave-pdf-pages": Tool(organize_extra.interleave_pdf_pages),
    "split-pdf-by-file-size": Tool(organize_extra.split_pdf_by_file_size),
    "split-pdf-by-page-count": Tool(organize_extra.split_pdf_by_page_count),
    "split-pdf-by-bookmarks": Tool(organize_extra.split_pdf_by_bookmarks),
    "split-pdf-by-text": Tool(organize_extra.split_pdf_by_text),

    # Edit PDF
    "edit-pdf": Tool(edit.edit),
    "edit-pdf-text": Tool(edit_extra.edit_pdf_text),
    "add-text-to-pdf": Tool(edit_extra.add_text_to_pdf),
    "add-images-to-pdf": Tool(edit_extra.add_images_to_pdf),
    "add-shapes-to-pdf": Tool(edit_extra.add_shapes_to_pdf),
    "draw-on-pdf": Tool(edit_extra.draw_on_pdf),
    "highlight-pdf": Tool(edit_extra.highlight_pdf),
    "underline-pdf-text": Tool(edit_extra.underline_pdf_text),
    "strikethrough-pdf-text": Tool(edit_extra.strikethrough_pdf_text),
    "add-comments-to-pdf": Tool(edit_extra.add_comments_to_pdf),
    "add-sticky-notes": Tool(edit_extra.add_sticky_notes),
    "remove-watermark": Tool(edit_extra.remove_watermark),
    "watermark-pdf": Tool(stamp.watermark),
    "add-pdf-background": Tool(edit_extra.add_pdf_background),
    "change-pdf-background-color": Tool(edit_extra.change_pdf_background_color),
    "add-links-to-pdf": Tool(edit_extra.add_links_to_pdf),
    "edit-pdf-metadata": Tool(edit_extra.edit_pdf_metadata),
    "add-stamps-to-pdf": Tool(edit_extra.add_stamps_to_pdf),

    # PDF Security
    "unlock-pdf": Tool(security.unlock),
    "protect-pdf": Tool(security.protect),
    "set-pdf-permissions": Tool(soe.set_pdf_permissions),
    "redact-pdf": Tool(soe.redact_pdf),
    "permanently-remove-sensitive-information": Tool(soe.permanently_remove_sensitive_information),
    "remove-hidden-information": Tool(soe.remove_hidden_information),
    "verify-pdf-integrity": Tool(soe.verify_pdf_integrity),

    # Compress & Optimize
    "compress-pdf": Tool(pages.compress),
    "convert-pdf-to-grayscale": Tool(pages.grayscale),
    "convert-pdf-to-black-and-white": Tool(soe.convert_pdf_to_bw),
    "flatten-pdf": Tool(soe.flatten_pdf),
    "linearize-pdf": Tool(soe.linearize_pdf),
    "repair-pdf": Tool(soe.repair_pdf),
    "remove-duplicate-pdf-objects": Tool(soe.remove_duplicate_pdf_objects),
    "remove-embedded-images": Tool(soe.remove_embedded_images),
    "remove-embedded-fonts": Tool(soe.remove_embedded_fonts),
    "remove-pdf-metadata": Tool(info.remove_metadata),

    # OCR & Scanning
    "ocr-pdf": Tool(ocr.ocr_pdf),
    "ocr-selected-pages": Tool(ocr.ocr_selected_pages),
    "ocr-selected-region": Tool(ocr.ocr_selected_region),
    "scan-to-pdf": Tool(ocr.scan_to_pdf),
    "detect-pdf-document-language": Tool(ocr.detect_pdf_document_language),
    "auto-rotate-scanned-pages": Tool(ocr.auto_rotate_scanned_pages),
    "deskew-scanned-pdf": Tool(ocr.deskew_scanned_pdf),
    "remove-scan-noise": Tool(ocr.remove_scan_noise),
    "enhance-scanned-pdf": Tool(ocr.enhance_scanned_pdf),
    "ocr-to-word": Tool(ocr.ocr_to_word),
    "ocr-to-excel": Tool(ocr.ocr_to_excel),
    "ocr-to-txt": Tool(ocr.ocr_to_txt),
    "ocr-to-csv": Tool(ocr.ocr_to_csv),
    "ocr-to-json": Tool(ocr.ocr_to_json),
    "ocr-handwriting": Tool(ocr.ocr_handwriting),
    "ocr-receipt": Tool(ocr.ocr_receipt),
    "ocr-invoice": Tool(ocr.ocr_invoice),
    "ocr-id-card": Tool(ocr.ocr_id_card),
    "ocr-passport": Tool(ocr.ocr_passport),

    # PDF Forms
    "create-pdf-forms": Tool(fs.create_pdf_forms),
    "fill-pdf-forms": Tool(fs.fill_pdf_forms),
    "extract-pdf-form-fields": Tool(fs.extract_pdf_form_fields),
    "edit-pdf-form-fields": Tool(fs.edit_pdf_form_fields),
    "pdf-form-builder": Tool(fs.pdf_form_builder),
    "auto-fill-pdf-forms": Tool(fs.auto_fill_pdf_forms),
    "import-pdf-form-data": Tool(fs.import_pdf_form_data),
    "flatten-pdf-forms": Tool(fs.flatten_pdf_forms),
    "pdf-form-templates": Tool(fs.pdf_form_templates),
    "validate-pdf-form-fields": Tool(fs.validate_pdf_form_fields),

    # PDF Signatures
    "sign-pdf": Tool(stamp.sign),
    "request-electronic-signature": Tool(fs.request_electronic_signature),
    "verify-pdf-signature": Tool(fs.verify_pdf_signature),
    "add-digital-certificate": Tool(fs.add_digital_certificate),
    "validate-digital-certificate": Tool(fs.validate_digital_certificate),
    "add-multiple-signature-fields": Tool(fs.add_multiple_signature_fields),
    "signature-placement-tool": Tool(fs.signature_placement_tool),
    "verify-document-signature-integrity": Tool(fs.verify_document_signature_integrity),

    # Extract PDF Data
    "extract-pdf-text": Tool(info.extract_text),
    "extract-pdf-images": Tool(ecia.extract_pdf_images),
    "extract-pdf-tables": Tool(ecia.extract_pdf_tables),
    "extract-pdf-links": Tool(ecia.extract_pdf_links),
    "extract-pdf-annotations": Tool(ecia.extract_pdf_annotations),
    "extract-pdf-attachments": Tool(ecia.extract_pdf_attachments),
    "extract-pdf-bookmarks": Tool(ecia.extract_pdf_bookmarks),
    "extract-pdf-form-data": Tool(fs.extract_pdf_form_fields),
    "extract-pdf-fonts": Tool(ecia.extract_pdf_fonts),
    "extract-pdf-page-dimensions": Tool(ecia.extract_pdf_page_dimensions),
    "extract-pdf-colors": Tool(ecia.extract_pdf_colors),
    "extract-pdf-structured-data": Tool(ecia.extract_pdf_structured_data),
    "extract-pdf-key-value-pairs": Tool(ecia.extract_pdf_key_value_pairs),

    # PDF Comparison
    "pdf-comparison": Tool(info.compare),
    "compare-pdf-metadata": Tool(ecia.compare_pdf_metadata),
    "compare-pdf-text": Tool(info.compare),
    "visual-pdf-comparison": Tool(ecia.visual_pdf_comparison),
    "compare-pdf-page-images": Tool(ecia.compare_pdf_page_images),
    "detect-document-changes": Tool(info.compare),

    # PDF Productivity (server-side)
    "pdf-full-text-search": Tool(ecia.pdf_full_text_search),
    "search-and-highlight-pdf": Tool(edit_extra.highlight_pdf),
    "find-and-replace-pdf-text": Tool(edit_extra.edit_pdf_text),
    "pdf-bookmark-manager": Tool(ecia.pdf_bookmark_manager),
    "pdf-table-of-contents-generator": Tool(ecia.pdf_table_of_contents_generator),
    "pdf-document-outline": Tool(ecia.extract_pdf_bookmarks),

    # Advanced PDF Tools
    "pdfa-converter": Tool(convert_extra.pdf_to_pdfa),
    "pdfa-validator": Tool(ecia.pdfa_validator),
    "pdf-portfolio-creator": Tool(ecia.pdf_portfolio_creator),
    "pdf-booklet-maker": Tool(ecia.pdf_booklet_maker),
    "n-up-pdf": Tool(ecia.n_up_pdf),
    "pdf-imposition-tool": Tool(ecia.pdf_imposition_tool),
    "pdf-print-ready-converter": Tool(ecia.pdf_print_ready_converter),
    "add-bleed-to-pdf": Tool(ecia.add_bleed_to_pdf),
    "add-margins-to-pdf": Tool(ecia.add_margins_to_pdf),
    "qr-code-generator-for-pdf": Tool(ecia.qr_code_generator_for_pdf),
    "pdf-page-dimension-analyzer": Tool(ecia.extract_pdf_page_dimensions),
    "pdf-font-analyzer": Tool(ecia.extract_pdf_fonts),
    "pdf-page-count-analyzer": Tool(ecia.pdf_structure_analyzer),
    "pdf-file-size-analyzer": Tool(ecia.pdf_structure_analyzer),

    # PDF Information & Validation
    "pdf-metadata-viewer": Tool(info.metadata),
    "pdf-metadata-editor": Tool(edit_extra.edit_pdf_metadata),
    "pdf-version-checker": Tool(ecia.pdf_structure_analyzer),
    "pdf-compatibility-checker": Tool(soe.verify_pdf_integrity),
    "pdf-page-size-checker": Tool(ecia.extract_pdf_page_dimensions),
    "pdf-font-inspector": Tool(ecia.extract_pdf_fonts),
    "pdf-structure-analyzer": Tool(ecia.pdf_structure_analyzer),
    "pdfa-compliance-checker": Tool(ecia.pdfa_validator),
    "pdf-encryption-inspector": Tool(ecia.pdf_encryption_inspector),
    "pdf-digital-signature-inspector": Tool(fs.verify_pdf_signature),
}

#: tools that take no uploaded file (content comes from options)
NO_FILE_TOOLS = {"html-to-pdf", "text-to-pdf", "create-pdf-forms", "pdf-form-builder", "pdf-form-templates"}


def availability() -> dict[str, bool]:
    soffice = office.soffice_path() is not None
    out: dict[str, bool] = {}
    for slug, t in REGISTRY.items():
        if t.needs == "libreoffice":
            out[slug] = soffice
        else:
            out[slug] = True
    return out
