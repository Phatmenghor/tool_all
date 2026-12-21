# Python worker slim-down

## Step 0. Source baseline

Branch test/full-tool-verification. No test, build, container or live database access. Image sizes and measured test totals before and after are pending reviewer verification.

7374 lines in worker app, scripts and tests (.py/.sh). Worker test definitions by file before edits:

- test_all_audio_engines.py: test_ffmpeg_helpers_unit, test_synthetic_wav_roundtrip, test_validation_without_ffmpeg, test_engine_unavailable_is_clean, test_subprocess_policy, test_converter_formats, test_trim_and_fade, test_merge_and_crossfade, test_compress_target_size, test_volume_gain_peak_loudnorm, test_speed_pitch, test_ringtone, test_media_error_is_clean, test_topup_noise_filter
- test_all_video_engines.py: test_container_helpers, test_resize_plan_maths, test_validation_without_ffmpeg, test_option_validation, test_engine_unavailable_is_clean, test_subprocess_policy, test_make_video_fixture, test_converter_containers, test_compressor_modes, test_trimmer, test_merger, test_resizer, test_audio_extract_and_mute, test_gif, test_speed, test_rotate_flip, test_media_error_is_clean, test_size_and_length_caps
- test_api_security.py: test_health_reports_tools_and_needs_no_key, test_requires_worker_key, test_unknown_tool_and_bad_json, test_extension_and_content_must_match, test_malformed_empty_and_truncated_pdfs, test_file_size_limit_is_enforced_server_side, test_page_limit_is_enforced, test_errors_never_leak_paths_or_tracebacks, test_encrypted_pdf_is_rejected_by_other_tools, test_hard_limits_cap_what_the_backend_may_ask_for, test_result_filename_is_sanitised
- test_requirements_audit.py: test_every_third_party_import_is_pinned, test_ocr_and_pdf_runtime_packages_are_pinned
- test_runtime.py: test_timeout_kills_runaway_job, test_runner_timeout_with_real_blocking_tool, test_no_temp_files_left_behind, test_concurrent_requests_all_succeed, test_page_range_parser_edge_cases, test_settings_refuse_weak_worker_key, test_runner_reports_a_dead_child_at_once_not_as_timeout, test_runner_keeps_a_result_posted_just_before_exit, test_job_processes_get_few_malloc_arenas, test_layout_model_tools_finish_under_the_memory_cap

Catalog sources (explicit strategy fields, recursively scanned):

- audio-tools.json: 8 strategy fields; no explicit non-client strategy
- calculator-tools.json: 10 strategy fields; no explicit non-client strategy
- categories.json: 0 strategy fields; no explicit non-client strategy
- client-manifest.json: 0 strategy fields; no explicit non-client strategy
- color-tools.json: 5 strategy fields; no explicit non-client strategy
- data-csv-tools.json: 6 strategy fields; no explicit non-client strategy
- date-time-tools.json: 5 strategy fields; no explicit non-client strategy
- developer-tools.json: 23 strategy fields; no explicit non-client strategy
- document-office-tools.json: 8 strategy fields; ('powerpoint-to-images', 'SERVER_PYTHON')
- file-archive-tools.json: 7 strategy fields; no explicit non-client strategy
- free-api.json: 1 strategy fields; ('free-api', 'SERVER_API')
- image-tools.json: 16 strategy fields; no explicit non-client strategy
- json-tools.json: 144 strategy fields; no explicit non-client strategy
- pdf-master-243.json: 22 strategy fields; no explicit non-client strategy
- pdf-platform-extra.json: 3 strategy fields; no explicit non-client strategy
- qr-barcode-tools.json: 6 strategy fields; no explicit non-client strategy
- security-privacy-tools.json: 5 strategy fields; no explicit non-client strategy
- text-tools.json: 8 strategy fields; no explicit non-client strategy
- tool-content-seed.json: 0 strategy fields; no explicit non-client strategy
- tools.json: 20 strategy fields; ('word-to-pdf', 'PYTHON_WORKER'), ('excel-to-pdf', 'PYTHON_WORKER'), ('powerpoint-to-pdf', 'PYTHON_WORKER'), ('pdf-to-jpg', 'PYTHON_WORKER'), ('jpg-to-pdf', 'PYTHON_WORKER'), ('merge-pdf', 'PYTHON_WORKER'), ('split-pdf', 'PYTHON_WORKER'), ('compress-pdf', 'PYTHON_WORKER'), ('rotate-pdf', 'PYTHON_WORKER'), ('unlock-pdf', 'PYTHON_WORKER'), ('protect-pdf', 'PYTHON_WORKER'), ('sign-pdf', 'PYTHON_WORKER'), ('watermark-pdf', 'PYTHON_WORKER'), ('add-page-numbers', 'PYTHON_WORKER'), ('extract-pdf-pages', 'PYTHON_WORKER'), ('delete-pdf-pages', 'PYTHON_WORKER'), ('rearrange-pdf-pages', 'PYTHON_WORKER')
- unit-conversion-tools.json: 8 strategy fields; no explicit non-client strategy
- video-tools.json: 10 strategy fields; no explicit non-client strategy

Worker registry before edits:

- pdf-to-word: multi_file(convert.pdf_to_word, accept=[".pdf"])),
- word-to-pdf: multi_file(office.word_to_pdf, accept=[".docx", ".doc"]), "libreoffice"),
- excel-to-pdf: multi_file(office.excel_to_pdf, accept=[".xlsx", ".xls"]), "libreoffice"),
- powerpoint-to-pdf: multi_file(office.powerpoint_to_pdf, accept=[".pptx", ".ppt"]), "libreoffice"),
- compress-pdf: multi_file(pages.compress, accept=[".pdf"])),
- heic-to-jpg: icv.heic_to_jpg, "heif"),
- powerpoint-to-images: opp.powerpoint_to_images, "libreoffice"),
- audio-format-converter: audio_tools via xkit, calc_common and av_common
- audio-trimmer-cutter: audio_tools via xkit, calc_common and av_common
- audio-merger-joiner: audio_tools via xkit, calc_common and av_common
- audio-compressor-size-reducer: audio_tools via xkit, calc_common and av_common
- audio-volume-normalizer-booster: audio_tools via xkit, calc_common and av_common
- audio-speed-pitch-changer: audio_tools via xkit, calc_common and av_common
- audio-ringtone-maker: audio_tools via xkit, calc_common and av_common
- audio-noise-reduction-highpass-filter: audio_tools via xkit, calc_common and av_common
- video-format-converter: video_tools via xkit, calc_common and av_common
- video-compressor-target-size: video_tools via xkit, calc_common and av_common
- video-trimmer-cutter: video_tools via xkit, calc_common and av_common
- video-merger-concatenator: video_tools via xkit, calc_common and av_common
- video-resizer-aspect-ratio-cropper: video_tools via xkit, calc_common and av_common
- video-to-audio-extractor: video_tools via xkit, calc_common and av_common
- video-mute-remove-audio: video_tools via xkit, calc_common and av_common
- video-to-gif-converter: video_tools via xkit, calc_common and av_common
- video-speed-changer: video_tools via xkit, calc_common and av_common
- video-rotate-flip-editor: video_tools via xkit, calc_common and av_common

CatalogSyncService seeds tool_definitions from bundled JSON; Flyway V18, V33-36 and V45-46 include historical strategy changes and curation. Existing custom rows need a live DB check. EngineRegistry previously mapped every code to its own workerSlug and assigned category families. JobServiceImpl submit and preview both sent tool.slug to WorkerClient.process. ToolUsabilityImpl reads worker health for server eligibility and the client manifest for browser eligibility. Admin workerTools is a dynamic health map consumed by the dashboard. Compose backend depends on worker health; nginx exposes the app, not a worker processing route. Windows override exposes port 8090 for local development.

## Step 1. Decisions

Keep powerpoint-to-images, office_pptx rendering, office_common LibreOffice and OOXML checks, file_common ZIP and filename safety, options, limits, runner and HTTP service. Remove all other registered slugs above; each uses CLIENT_SIDE. Drop the PDF/image/audio/video implementations and xkit support. office_word supplied helpers for unused presentation functions. Drop the registry-based client golden exporter and its shell wrapper; keep frontend golden files and parity tests. free-api remains a separate SERVER_API registration.

The 17 PYTHON_WORKER labels in tools.json are historical definition metadata. CatalogSyncService.sync loads strategies from pdf-master-243.json, whose 22 strategies are CLIENT_SIDE. No bundled HYBRID fallback. Runtime DB overrides remain unverified.

## Step 2. Edits

Deleted worker files: app\tools\_common.py, app\tools\audio_tools.py, app\tools\av_common.py, app\tools\calc_common.py, app\tools\convert.py, app\tools\image_common.py, app\tools\image_convert.py, app\tools\office_word.py, app\tools\pages.py, app\tools\video_tools.py, app\tools\xkit.py, app\pageranges.py, scripts\export_client_golden.py, scripts\golden.sh, tests\test_all_video_engines.py, tests\test_all_audio_engines.py, tests\xcat.py. Trimmed the retained modules to the slide renderer and its dependency chain.

JobApiTest methods replaced or removed (client submission, obsolete batch behavior, or renamed for PPTX): batchTotalAboveTheCeilingIsRejectedWithoutReachingTheWorker, developerToolJobTakesTextOnlyAndIsForwardedToTheWorker, imageToolJobIsAcceptedAndForwardedToTheWorker, imageToolRejectsWrongExtensionAndFakeImages, mergeEndToEndWithTokenProtectedDownload, moreThanFiftyFilesAreRejected, multiFilePdfToolForwardsEveryFileAndBatchLimitsToTheWorker, multiFileResultMetaItemsAreReturnedOnTheJobResponse, multiFileStillEnforcesPerFileTypeAndSizeRules, oversizedMetaIsSlimmedInsteadOfFailingTheJob, textToolJobTakesTextOnlyAndIsForwardedToTheWorker. Token, expiry, history, accounting, input limits and worker-error cases now submit the slide fixture.
