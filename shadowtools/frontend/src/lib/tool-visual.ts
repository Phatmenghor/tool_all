/* A fitting icon and colour for every tool, chosen from its slug (merge -> combine, rotate -> rotate, ...). */
import { devGroupOf, type DevGroup } from "@/lib/dev-tools";
import { textGroupOf, type TextGroup } from "@/lib/text-tools";
import { fileGroupOf, type FileGroup } from "@/lib/file-tools";
import { imageGroupOf, type ImageGroup } from "@/lib/image-tools";
import { officeGroupOf, type OfficeGroup } from "@/lib/office-tools";
import { dataGroupOf, type DataGroup } from "@/lib/data-tools";
import { qrGroupOf, type QrGroup } from "@/lib/qr-tools";
import { calcGroupOf, type CalcGroup } from "@/lib/calc-tools";
import { timeGroupOf, type TimeGroup } from "@/lib/time-tools";
import { unitGroupOf, type UnitGroup } from "@/lib/unit-tools";
import { randomGroupOf, type RandomGroup } from "@/lib/random-tools";
import { colorGroupOf, type ColorGroup } from "@/lib/color-tools";
import { fontGroupOf, type FontGroup } from "@/lib/font-tools";
import { extraVisual, keywordIcon } from "@/lib/extra-visual";
import { ALargeSmall, Baseline, Brackets, Heading, LetterText, LineHeight, MoveHorizontal, ScanText, Variable } from "lucide-react";
import {
  ArrowUpDown,
  Combine,
  FileCode2,
  FileDiff,
  FileImage,
  FileInput,
  FileOutput,
  FilePenLine,
  FileSpreadsheet,
  FileText,
  Binary,
  Blend,
  Contrast,
  Crop,
  EyeOff,
  Frame,
  Globe,
  Grid3x3,
  ImageUp,
  Images,
  Info,
  Layers,
  LayoutGrid,
  Moon,
  Palette,
  Pipette,
  Ratio,
  Ruler,
  Scaling,
  ScanLine,
  Sparkles,
  Square,
  Sun,
  Droplets,
  FlipHorizontal2,
  Focus,
  Waves,
  Eraser,
  ImageDown,
  Expand,
  CircleDot,
  Link2,
  ListOrdered,
  Lock,
  LockOpen,
  Minimize2,
  Presentation,
  RotateCw,
  Scissors,
  SignatureIcon,
  Stamp,
  Trash2,
  Type,
  Wrench,
  Rainbow,
  Eye,
  SlidersHorizontal,
  Paintbrush,
  Orbit,
  Aperture,
  Sliders,
  SwatchBook,
  FlipVertical,
  BookOpen,
  Braces,
  Hash,
  KeyRound,
  Fingerprint,
  Regex,
  Clock,
  Network,
  QrCode,
  Code2,
  ShieldCheck,
  FileJson,
  FileType2,
  Database,
  Terminal,
  CalendarClock,
  GitCompare,
  CaseSensitive,
  Link,
  Shuffle,
  ArrowDownAZ,
  Calculator,
  Server,
  Smartphone,
  Dices,
  ScrollText,
  FileKey,
  Table2,
  Tags,
  TextCursorInput,
  Space,
  AlignJustify,
  WrapText,
  Languages,
  Replace,
  IndentIncrease,
  ArrowLeftRight,
  ListPlus,
  ListFilter,
  Columns3,
  Merge,
  Mail,
  Phone,
  AtSign,
  BarChart3,
  Repeat,
  FlipVertical2,
  Radio,
  Mic,
  FileStack,
  ShieldOff,
  BrushCleaning,
  ListX,
  Sigma,
  FileCode,
  FolderArchive,
  Archive,
  PackageOpen,
  FileSearch,
  Split,
  ScanSearch,
  FileDown,
  FileUp,
  Scale,
  FileCheck2,
  Store,
  ChartPie,
  BedDouble,
  LayoutList,
  Gem,
  SunMoon,
  Earth,
  Users,
  Hourglass,
  CalendarCheck,
  CalendarRange,
  CalendarSync,
  Wallet,
  Sprout,
  MoonStar,
  Sunrise,
  History,
  CalendarSearch,
  ClockArrowUp,
  Watch,
  Briefcase,
  type LucideIcon,
  Filter,
  ArrowDownUp,
  Rows3,
  UserX,
  Copy,
  Table,
  Barcode,
  ScanBarcode,
  ScanQrCode,
  Wifi,
  ContactRound,
  MessageSquare,
  MapPin,
  CalendarPlus,
  MessageCircle,
  Printer,
  Boxes,
  LockKeyhole,
  UserRound,
  IdCard,
  Building2,
  Ticket,
  Spade,
  Disc3,
  Thermometer,
  Cuboid,
  Gauge,
  TriangleRight,
  Wind,
  Plug,
  Dumbbell,
  AudioWaveform,
  HardDrive,
  Monitor,
  BatteryCharging,
  Lightbulb,
  Volume2,
  Radiation,
  ChefHat,
  Shirt,
  Percent,
  Divide,
  FunctionSquare,
  Landmark,
  House,
  PiggyBank,
  Coins,
  Tag,
  Receipt,
  HandCoins,
  BadgePercent,
  Cake,
  CalendarDays,
  Timer,
  GraduationCap,
  Flame,
  Activity,
  Fuel,
  Zap,
  Shapes,
  Weight,
  TrendingUp,
  Banknote,
} from "lucide-react";

export interface ToolVisual {
  Icon: LucideIcon;
  /** CSS gradient for the icon tile */
  gradient: string;
  /** soft glow colour for the tile shadow */
  glow: string;
  /** solid category colour for a bare icon */
  color: string;
}

const g = (h1: number, h2: number): Pick<ToolVisual, "gradient" | "glow" | "color"> => ({
  color: `hsl(${h1} 72% 48%)`,
  gradient: `linear-gradient(135deg, hsl(${h1} 88% 62%), hsl(${h2} 88% 50%))`,
  glow: `0 10px 24px -10px hsl(${h1} 88% 55% / 0.6)`,
});

const RULES: { match: RegExp; Icon: LucideIcon; hue: [number, number] }[] = [
  { match: /merge|combine/, Icon: Combine, hue: [265, 285] },
  { match: /split/, Icon: Scissors, hue: [24, 8] },
  { match: /compress|grayscale/, Icon: Minimize2, hue: [158, 172] },
  { match: /rotate/, Icon: RotateCw, hue: [330, 345] },
  { match: /rearrange|reverse/, Icon: ArrowUpDown, hue: [38, 24] },
  { match: /delete|remove/, Icon: Trash2, hue: [2, 350] },
  { match: /extract/, Icon: FileOutput, hue: [195, 210] },
  { match: /forms/, Icon: FilePenLine, hue: [150, 168] },
  { match: /flatten|repair/, Icon: Wrench, hue: [30, 14] },
  { match: /ocr/, Icon: ScanLine, hue: [290, 310] },
  { match: /n-up|booklet/, Icon: LayoutGrid, hue: [322, 338] },
  { match: /reader/, Icon: BookOpen, hue: [200, 216] },
  { match: /page-numbers/, Icon: ListOrdered, hue: [280, 300] },
  { match: /watermark/, Icon: Stamp, hue: [210, 230] },
  { match: /sign/, Icon: SignatureIcon, hue: [240, 258] },
  { match: /protect|redact/, Icon: Lock, hue: [225, 245] },
  { match: /unlock/, Icon: LockOpen, hue: [45, 30] },
  { match: /metadata/, Icon: Info, hue: [188, 202] },
  { match: /compar|diff/, Icon: FileDiff, hue: [170, 190] },
  { match: /metadata-editor|add-text|add-images|headers|crop|resize/, Icon: FilePenLine, hue: [48, 36] },
  { match: /html|markdown/, Icon: FileCode2, hue: [252, 270] },
  { match: /text-to/, Icon: Type, hue: [200, 218] },
  { match: /jpg-to-pdf|png-to-pdf|webp-to-pdf|tiff-to-pdf/, Icon: ImageUp, hue: [340, 355] },
  { match: /pdf-to-(jpg|png|image)/, Icon: FileImage, hue: [14, 0] },
  { match: /pdf-to-excel|excel/, Icon: FileSpreadsheet, hue: [140, 156] },
  { match: /pdf-to-power|power/, Icon: Presentation, hue: [20, 6] },
  { match: /pdf-to-word|word/, Icon: FileInput, hue: [214, 228] },
];

/* Image Tools: one icon per tool, one colour family per group (convert = rose, compress = green, geometry = blue,
 * filters = violet, privacy = indigo, compose = amber). The hue shifts a little per tool so neighbours are easy to tell apart. */
const IMAGE_HUE: Record<ImageGroup, number> = { convert: 345, compress: 158, geometry: 205, filters: 275, privacy: 228, compose: 32 };

const IMAGE_ICONS: Record<string, LucideIcon> = {
  "ico-converter": Square,
  "ico-to-png": Square,
  "image-to-base64": Binary,
  "base64-to-image": Binary,
  "svg-to-png": Sparkles,
  "svg-to-jpg": Sparkles,
  "compress-image": Minimize2,
  "compress-jpg": Minimize2,
  "compress-png": Minimize2,
  "compress-webp": Minimize2,
  "optimize-image-for-web": Globe,
  "resize-image": Scaling,
  "bulk-resize-images": Images,
  "crop-image": Crop,
  "aspect-ratio-cropper": Ratio,
  "rotate-image": RotateCw,
  "flip-image": FlipHorizontal2,
  "auto-orient-image": ScanLine,
  "straighten-image": Ruler,
  "add-image-border": Frame,
  "pad-image-to-square": Expand,
  "trim-image-whitespace": Eraser,
  "grayscale-image": Contrast,
  "black-and-white-image": Contrast,
  "invert-image-colors": Blend,
  "sepia-filter": Sun,
  "blur-image": Droplets,
  "sharpen-image": Focus,
  "adjust-brightness-contrast": Sun,
  "adjust-saturation-hue": Palette,
  "gamma-correction": Moon,
  "pixelate-image": Grid3x3,
  "vignette-filter": CircleDot,
  "duotone-filter": Layers,
  "watermark-image": Stamp,
  "add-text-to-image": Type,
  "blur-image-region": EyeOff,
  "strip-image-metadata": Eraser,
  "image-metadata-viewer": Info,
  "merge-images": Combine,
  "image-collage-maker": LayoutGrid,
  "split-image-grid": Grid3x3,
  "round-image-corners": CircleDot,
  "change-image-dpi": Waves,
  "favicon-generator": Link2,
  "color-palette-extractor": Pipette,
};

/* Developer Tools: one icon per tool, one colour family per group (data formats = teal, encoding = indigo, security = rose,
 * text and code = amber, web and design = violet, network and time = sky). The hue shifts a little per tool so neighbours differ. */
const DEV_HUE: Record<DevGroup, number> = { data: 172, encoding: 238, security: 350, text: 36, web: 275, net: 200 };

const DEV_ICONS: Record<string, LucideIcon> = {
  "json-formatter": Braces,
  "json-minifier": Minimize2,
  "json-schema-validator": ShieldCheck,
  "json-to-yaml": FileJson,
  "yaml-to-json": FileJson,
  "json-to-csv": Table2,
  "csv-to-json": Table2,
  "json-to-xml": FileCode2,
  "xml-to-json": FileCode2,
  "json-to-toml": FileJson,
  "toml-to-json": FileJson,
  "json-to-typescript": FileType2,
  "xml-formatter": FileCode2,
  "yaml-formatter": FileText,
  "sql-formatter": Database,
  "env-to-json": Terminal,
  "base64-encoder": Binary,
  "base64-decoder": Binary,
  "url-encoder": Link,
  "url-decoder": Link,
  "html-entity-encoder": Code2,
  "html-entity-decoder": Code2,
  "jwt-decoder": KeyRound,
  "jwt-generator": KeyRound,
  "unicode-escape-converter": Type,
  "hex-text-converter": Hash,
  "binary-text-converter": Binary,
  "json-escape-unescape": Braces,
  "hash-generator": Hash,
  "hmac-generator": Fingerprint,
  "uuid-generator": Dices,
  "ulid-generator": Dices,
  "password-generator": Lock,
  "password-strength-analyzer": ShieldCheck,
  "basic-auth-header-generator": KeyRound,
  "rsa-keypair-generator": FileKey,
  "x509-certificate-decoder": ScrollText,
  "chmod-calculator": Terminal,
  "regex-tester": Regex,
  "text-diff-checker": GitCompare,
  "json-diff-checker": GitCompare,
  "case-converter": CaseSensitive,
  "slug-generator": Link2,
  "lorem-ipsum-generator": Type,
  "line-sorter-deduplicator": ArrowDownAZ,
  "word-char-byte-counter": TextCursorInput,
  "curl-to-fetch-converter": Shuffle,
  "cron-expression-parser": CalendarClock,
  "semver-comparator": Tags,
  "ascii-table-generator": Table2,
  "markdown-to-html": FileCode2,
  "html-to-markdown": FileText,
  "html-minifier": Minimize2,
  "css-minifier": Minimize2,
  "js-minifier": Minimize2,
  "color-converter": Palette,
  "wcag-contrast-checker": Contrast,
  "meta-tag-generator": Tags,
  "svg-optimizer": Sparkles,
  "qr-code-generator": QrCode,
  "unix-timestamp-converter": Clock,
  "url-parser": Globe,
  "query-string-to-json": Braces,
  "subnet-cidr-calculator": Network,
  "number-base-converter": Calculator,
  "http-status-code-lookup": Server,
  "mime-type-lookup": FileType2,
  "user-agent-parser": Smartphone,
};

/* Text Tools: one icon per tool, one colour family per group (clean and format = emerald, lines and lists = blue,
 * extract and analyze = orange, transform and fun = fuchsia). The hue shifts a little per tool so neighbours differ. */
const TEXT_HUE: Record<TextGroup, number> = { clean: 152, lines: 222, extract: 22, transform: 312 };

const TEXT_ICONS: Record<string, LucideIcon> = {
  "remove-extra-spaces": Space,
  "remove-line-breaks": AlignJustify,
  "add-line-breaks": WrapText,
  "remove-empty-lines": Trash2,
  "strip-punctuation-symbols": Eraser,
  "normalize-unicode-text": Languages,
  "find-and-replace-text": Replace,
  "indent-unindent-text": IndentIncrease,
  "reverse-text": ArrowLeftRight,
  "shuffle-lines": Shuffle,
  "add-line-numbers": ListOrdered,
  "add-prefix-suffix-lines": ListPlus,
  "filter-lines": ListFilter,
  "extract-column-from-text": Columns3,
  "join-split-text": Merge,
  "compare-lists": GitCompare,
  "extract-emails": Mail,
  "extract-urls": Link,
  "extract-phone-numbers": Phone,
  "extract-numbers": Hash,
  "extract-hashtags-mentions": AtSign,
  "word-frequency-counter": BarChart3,
  "text-readability-analyzer": BookOpen,
  "text-repeater": Repeat,
  "fancy-unicode-text": Sparkles,
  "upside-down-text": FlipVertical2,
  "morse-code-converter": Radio,
  "rot13-caesar-cipher": KeyRound,
  "nato-phonetic-converter": Mic,
  "random-text-picker": Dices,
};

/* File & Archive Tools: one icon per tool, one colour family per group (archives = amber, spreadsheets and tables = green,
 * inspect and verify = sky, utilities = purple). The hue shifts a little per tool so neighbours differ. */
const FILE_HUE: Record<FileGroup, number> = { archives: 38, tabular: 142, inspect: 200, utilities: 268 };

const FILE_ICONS: Record<string, LucideIcon> = {
  "create-zip-archive": FolderArchive,
  "extract-zip-archive": PackageOpen,
  "zip-inspector": ScanSearch,
  "create-tar-gz-archive": Archive,
  "extract-tar-gz-archive": PackageOpen,
  "gzip-compress-file": Minimize2,
  "gzip-decompress-file": FileDown,
  "zip-to-tar-gz": ArrowLeftRight,
  "tar-gz-to-zip": ArrowLeftRight,
  "csv-to-excel": FileSpreadsheet,
  "excel-to-csv": Table2,
  "excel-to-json": FileJson,
  "json-file-to-excel": FileSpreadsheet,
  "csv-delimiter-converter": Replace,
  "merge-csv-files": Merge,
  "file-hash-generator": Hash,
  "file-checksum-verifier": FileCheck2,
  "file-type-detector": FileSearch,
  "file-size-analyzer": Scale,
  "compare-two-files": FileDiff,
  "hex-file-viewer": Binary,
  "split-file-into-chunks": Split,
  "merge-file-chunks": Combine,
  "file-to-base64": FileUp,
  "base64-file-decoder": FileDown,
  "line-ending-converter": WrapText,
  "file-encoding-converter": Languages,
  "sqlite-db-inspector": Database,
};

/* Document & Office Tools: one icon per tool, one colour family per group (Word = blue, format conversions = teal, Excel = green,
 * PowerPoint = orange, text and reading = violet, privacy = rose). The hue shifts a little per tool so neighbours differ. */
const OFFICE_HUE: Record<OfficeGroup, number> = { word: 217, convert: 175, excel: 142, ppt: 22, text: 268, privacy: 340 };

const OFFICE_ICONS: Record<string, LucideIcon> = {
  "word-to-txt": FileText,
  "word-to-html": FileCode2,
  "word-to-markdown": FileCode,
  "word-to-rtf": FileOutput,
  "word-to-odt": FileOutput,
  "txt-to-word": FilePenLine,
  "markdown-to-word": FilePenLine,
  "html-to-word": FileInput,
  "odt-to-word": FileInput,
  "rtf-to-word": FileInput,
  "merge-word-documents": Combine,
  "extract-images-from-word": Images,
  "rtf-to-txt": FileText,
  "odt-to-txt": FileText,
  "word-inspector": ScanSearch,
  "merge-excel-workbooks": Combine,
  "split-excel-sheets": Split,
  "excel-to-html": FileCode2,
  "excel-to-markdown": Table2,
  "excel-to-ods": FileOutput,
  "ods-to-excel": FileInput,
  "clean-excel-whitespace": BrushCleaning,
  "remove-duplicate-excel-rows": ListX,
  "excel-formula-to-values": Sigma,
  "excel-sheet-inspector": ScanSearch,
  "powerpoint-to-txt": FileText,
  "powerpoint-to-images": FileImage,
  "images-to-powerpoint": Presentation,
  "extract-images-from-powerpoint": Images,
  "merge-powerpoint-presentations": FileStack,
  "powerpoint-to-odp": FileOutput,
  "odp-to-powerpoint": FileInput,
  "powerpoint-inspector": ScanSearch,
  "remove-office-metadata": ShieldOff,
};

/* Data & CSV Tools: one icon per tool, one colour family per group (cleaning = teal, reshaping = indigo, analysis = amber, conversion = sky, mock data = pink). */
const DATA_HUE: Record<DataGroup, number> = { clean: 172, reshape: 238, analyze: 38, convert: 200, mock: 322 };

const DATA_ICONS: Record<string, LucideIcon> = {
  "clean-csv-data": Eraser,
  "deduplicate-csv-rows": Copy,
  "fill-missing-csv-values": ListFilter,
  "filter-csv-rows": Filter,
  "sort-csv-rows": ArrowDownUp,
  "select-reorder-csv-columns": Columns3,
  "split-csv-file": Split,
  "transpose-csv": Replace,
  "pivot-csv-table": Table,
  "unpivot-csv-table": Rows3,
  "join-csv-files": Merge,
  "group-aggregate-csv": Sigma,
  "csv-profiler-summary": BarChart3,
  "validate-csv-structure": FileCheck2,
  "compare-csv-files": GitCompare,
  "anonymize-csv-columns": UserX,
  "csv-to-sql-inserts": Database,
  "csv-to-markdown-table": Table2,
  "csv-to-html-table": FileCode2,
  "csv-to-ndjson": FileJson,
  "ndjson-to-csv": Table2,
  "json-to-ndjson": FileJson,
  "ndjson-to-json": FileJson,
  "generate-mock-csv-data": Dices,
};

/* QR & Barcode Tools: one icon per tool, one colour family per group (QR generators = violet, barcodes = slate-blue, scanning = emerald, label sheets = amber). */
const QR_HUE: Record<QrGroup, number> = { qr: 262, barcode: 214, scan: 158, sheet: 32 };

const QR_ICONS: Record<string, LucideIcon> = {
  "wifi-qr-generator": Wifi,
  "vcard-qr-generator": ContactRound,
  "email-qr-generator": Mail,
  "sms-qr-generator": MessageSquare,
  "phone-qr-generator": Phone,
  "geo-location-qr-generator": MapPin,
  "calendar-event-qr-generator": CalendarPlus,
  "whatsapp-qr-generator": MessageCircle,
  "styled-qr-code-generator": Palette,
  "bulk-qr-code-generator": Layers,
  "barcode-generator": Barcode,
  "ean13-barcode-generator": Barcode,
  "upca-barcode-generator": Barcode,
  "code128-barcode-generator": Barcode,
  "isbn-barcode-generator": Tags,
  "bulk-barcode-generator": Boxes,
  "qr-code-scanner": ScanQrCode,
  "barcode-scanner": ScanBarcode,
  "qr-from-pdf-scanner": ScanLine,
  "barcode-check-digit-validator": FileCheck2,
  "qr-label-sheet-generator": Printer,
  "barcode-label-sheet-generator": LayoutGrid,
};

/* Calculator Tools: one icon per tool, one colour family per group (maths = indigo, money = emerald, dates and school = amber, health and everyday = rose). */
const CALC_HUE: Record<CalcGroup, number> = { math: 238, money: 152, date: 38, health: 346 };

const CALC_ICONS: Record<string, LucideIcon> = {
  "scientific-calculator": Calculator,
  "percentage-calculator": Percent,
  "fraction-ratio-calculator": Divide,
  "average-statistics-calculator": BarChart3,
  "prime-gcd-lcm-calculator": Hash,
  "quadratic-equation-solver": FunctionSquare,
  "loan-emi-calculator": Landmark,
  "mortgage-calculator": House,
  "compound-interest-calculator": TrendingUp,
  "simple-interest-calculator": Coins,
  "roi-investment-calculator": PiggyBank,
  "profit-margin-markup-calculator": Tag,
  "discount-calculator": BadgePercent,
  "sales-tax-vat-calculator": Receipt,
  "tip-bill-split-calculator": HandCoins,
  "salary-hourly-converter": Banknote,
  "age-calculator": Cake,
  "date-difference-calculator": CalendarDays,
  "time-duration-calculator": Timer,
  "gpa-grade-calculator": GraduationCap,
  "bmi-calculator": Weight,
  "bmr-calorie-calculator": Flame,
  "body-fat-calculator": Activity,
  "unit-converter": ArrowLeftRight,
  "fuel-trip-cost-calculator": Fuel,
  "electricity-cost-calculator": Zap,
  "geometry-area-volume-calculator": Shapes,
  "random-number-generator": Dices,
};

/* Date & Time Tools: one icon per tool, one colour family per group (time zones = sky, schedules = violet, calendars = teal). */
const TIME_HUE: Record<TimeGroup, number> = { zones: 205, schedules: 268, calendars: 172 };

const TIME_ICONS: Record<string, LucideIcon> = {
  "timezone-converter": Earth,
  "world-clock-meeting-planner": Users,
  "utc-iso8601-converter": Globe,
  "dst-transition-checker": Sun,
  "military-time-converter": Watch,
  "add-subtract-time-calculator": ClockArrowUp,
  "working-days-calculator": Briefcase,
  "countdown-target-calculator": Hourglass,
  "recurring-dates-generator": CalendarSync,
  "pay-period-schedule-generator": Wallet,
  "week-number-calculator": CalendarSearch,
  "quarter-fiscal-year-calculator": CalendarRange,
  "leap-year-checker": Sprout,
  "monthly-calendar-generator": CalendarDays,
  "yearly-calendar-generator": CalendarCheck,
  "day-of-week-finder": CalendarClock,
  "moon-phase-calculator": MoonStar,
  "sunrise-sunset-calculator": Sunrise,
  "roman-numeral-date-converter": History,
  "time-unit-converter": Timer,
  "time-zone-difference-calculator": ArrowLeftRight,
  "business-hours-checker": Store,
  "epoch-batch-converter": ListOrdered,
  "date-format-converter": Replace,
  "period-progress-calculator": ChartPie,
  "sleep-cycle-bedtime-calculator": BedDouble,
  "work-schedule-block-builder": LayoutList,
  "chronological-date-sorter": ArrowDownUp,
  "zodiac-birthstone-finder": Gem,
  "solstice-equinox-finder": SunMoon,
};

/* Unit Conversion Tools: one icon per tool, one colour family per group (physical = blue, engineering = orange, digital = indigo, everyday = emerald). */
const UNIT_HUE: Record<UnitGroup, number> = { physical: 215, engineering: 28, digital: 248, everyday: 155 };

const UNIT_ICONS: Record<string, LucideIcon> = {
  "length-distance-converter": Ruler,
  "weight-mass-converter": Weight,
  "temperature-converter": Thermometer,
  "area-converter": Square,
  "volume-capacity-converter": Cuboid,
  "speed-velocity-converter": Gauge,
  "angle-converter": TriangleRight,
  "pressure-converter": Wind,
  "energy-work-converter": Zap,
  "power-converter": Plug,
  "force-converter": Dumbbell,
  "torque-converter": RotateCw,
  "density-converter": Layers,
  "flow-rate-converter": Waves,
  "frequency-converter": AudioWaveform,
  "fuel-economy-converter": Fuel,
  "data-storage-converter": HardDrive,
  "data-transfer-rate-converter": Wifi,
  "css-typography-unit-converter": Code2,
  "resolution-dpi-ppi-converter": Monitor,
  "electrical-unit-converter": BatteryCharging,
  "luminance-illuminance-converter": Lightbulb,
  "sound-decibel-converter": Volume2,
  "radiation-dose-converter": Radiation,
  "cooking-measurement-converter": ChefHat,
  "clothing-shoe-size-converter": Shirt,
  "paper-size-converter": FileText,
  "metric-si-prefix-converter": Sigma,
};

/* Random & Generator Tools: one icon per tool, one colour family per group (tokens = violet, identities = pink, games = amber, qa = teal). */
const RANDOM_HUE: Record<RandomGroup, number> = { tokens: 268, identities: 330, games: 38, qa: 175 };

const RANDOM_ICONS: Record<string, LucideIcon> = {
  "guid-generator": Fingerprint,
  "nanoid-generator": Hash,
  "api-key-secret-generator": KeyRound,
  "passphrase-generator": LockKeyhole,
  "pin-code-generator": Grid3x3,
  "mac-address-generator": Network,
  "username-generator": AtSign,
  "random-name-generator": UserRound,
  "fake-profile-generator": IdCard,
  "random-email-address-generator": Mail,
  "random-company-brand-name-generator": Building2,
  "random-address-generator": MapPin,
  "dice-roller": Dices,
  "coin-flip-simulator": Coins,
  "lottery-number-generator": Ticket,
  "playing-card-shuffler-drawer": Spade,
  "random-team-generator": Users,
  "spin-wheel-decision-maker": Disc3,
  "bingo-card-generator": LayoutGrid,
  "random-color-generator": Palette,
  "random-ip-address-generator": Globe,
  "random-date-time-generator": CalendarClock,
  "random-string-generator": TextCursorInput,
  "random-word-generator": CaseSensitive,
  "random-hex-bytes-generator": Binary,
  "weighted-random-selector": Scale,
};

/* Color Tools: one icon per tool, one colour family per group (palettes = magenta, mixing = cyan, gradients = orange, spaces = green). */
const COLOR_HUE: Record<ColorGroup, number> = { palettes: 318, mixing: 198, gradients: 22, spaces: 148 };

const COLOR_ICONS: Record<string, LucideIcon> = {
  "color-harmony-generator": Rainbow,
  "tints-and-shades-generator": Layers,
  "color-blindness-simulator": Eye,
  "accessible-text-color-finder": Contrast,
  "css-named-color-lookup": SwatchBook,
  "brand-palette-export-generator": Palette,
  "color-contrast-matrix-checker": Grid3x3,
  "color-mixer-blender": Blend,
  "color-inverter-complement": FlipVertical,
  "color-brightness-saturation-adjuster": SlidersHorizontal,
  "color-temperature-kelvin-converter": Thermometer,
  "alpha-rgba-to-hex-flattener": Droplets,
  "css-gradient-generator": Paintbrush,
  "gradient-midpoint-steps-generator": ListOrdered,
  "css-mesh-gradient-generator": Orbit,
  "color-swatch-card-generator": LayoutGrid,
  "color-picker-inspector": Pipette,
  "oklch-oklab-color-converter": Aperture,
  "lab-lch-color-converter": Sun,
  "hsv-hsb-color-converter": Sliders,
  "cmyk-ink-coverage-calculator": Printer,
  "color-difference-delta-e-calculator": Ruler,
};

/* Font & Typography Tools: one icon per tool, one colour family per group (preview = violet, css = blue, files = amber, math = teal). */
const FONT_HUE: Record<FontGroup, number> = { preview: 268, css: 214, files: 38, math: 172 };

const FONT_ICONS: Record<string, LucideIcon> = {
  "font-pairing-recommender": Combine,
  "font-specimen-waterfall-generator": Heading,
  "font-glyph-sheet-generator": Grid3x3,
  "typography-scale-generator": ALargeSmall,
  "fluid-typography-clamp-calculator": MoveHorizontal,
  "line-height-measure-calculator": LineHeight,
  "variable-font-css-previewer": Variable,
  "css-font-face-rule-generator": Brackets,
  "system-font-stack-generator": Monitor,
  "google-fonts-import-snippet-generator": Globe,
  "css-text-shadow-stroke-generator": Layers,
  "css-gradient-text-effects-generator": Paintbrush,
  "opentype-feature-settings-builder": Sparkles,
  "font-unicode-range-generator": Languages,
  "font-metadata-license-inspector": FileSearch,
  "font-metrics-baseline-analyzer": Baseline,
  "font-glyph-unicode-coverage-checker": ScanText,
  "font-file-converter": ArrowLeftRight,
  "font-subsetter": Scissors,
  "font-base64-data-uri-encoder": Binary,
  "font-size-contrast-readability-checker": Contrast,
  "kerning-tracking-letter-spacing-calculator": LetterText,
};

export function toolVisual(slug: string): ToolVisual {
  const extra = extraVisual(slug);
  if (extra) {
    let h = 0;
    for (const c of slug) h = (h * 31 + c.charCodeAt(0)) % 28;
    const base = (extra.hue + h - 14 + 360) % 360;
    return { Icon: extra.Icon, ...g(base, (base + 22) % 360) };
  }
  const dev = devGroupOf(slug);
  if (dev) {
    let h = 0;
    for (const c of slug) h = (h * 31 + c.charCodeAt(0)) % 28;
    const base = (DEV_HUE[dev] + h - 14 + 360) % 360;
    return { Icon: DEV_ICONS[slug] ?? Code2, ...g(base, (base + 22) % 360) };
  }
  const font = fontGroupOf(slug);
  if (font) {
    let h = 0;
    for (const c of slug) h = (h * 31 + c.charCodeAt(0)) % 28;
    const base = (FONT_HUE[font] + h - 14 + 360) % 360;
    return { Icon: FONT_ICONS[slug] ?? ALargeSmall, ...g(base, (base + 22) % 360) };
  }
  const color = colorGroupOf(slug);
  if (color) {
    let h = 0;
    for (const c of slug) h = (h * 31 + c.charCodeAt(0)) % 28;
    const base = (COLOR_HUE[color] + h - 14 + 360) % 360;
    return { Icon: COLOR_ICONS[slug] ?? Palette, ...g(base, (base + 22) % 360) };
  }
  const random = randomGroupOf(slug);
  if (random) {
    let h = 0;
    for (const c of slug) h = (h * 31 + c.charCodeAt(0)) % 28;
    const base = (RANDOM_HUE[random] + h - 14 + 360) % 360;
    return { Icon: RANDOM_ICONS[slug] ?? Dices, ...g(base, (base + 22) % 360) };
  }
  const unit = unitGroupOf(slug);
  if (unit) {
    let h = 0;
    for (const c of slug) h = (h * 31 + c.charCodeAt(0)) % 28;
    const base = (UNIT_HUE[unit] + h - 14 + 360) % 360;
    return { Icon: UNIT_ICONS[slug] ?? ArrowLeftRight, ...g(base, (base + 22) % 360) };
  }
  const time = timeGroupOf(slug);
  if (time) {
    let h = 0;
    for (const c of slug) h = (h * 31 + c.charCodeAt(0)) % 28;
    const base = (TIME_HUE[time] + h - 14 + 360) % 360;
    return { Icon: TIME_ICONS[slug] ?? Clock, ...g(base, (base + 22) % 360) };
  }
  const calc = calcGroupOf(slug);
  if (calc) {
    let h = 0;
    for (const c of slug) h = (h * 31 + c.charCodeAt(0)) % 28;
    const base = (CALC_HUE[calc] + h - 14 + 360) % 360;
    return { Icon: CALC_ICONS[slug] ?? Calculator, ...g(base, (base + 22) % 360) };
  }
  const qr = qrGroupOf(slug);
  if (qr) {
    let h = 0;
    for (const c of slug) h = (h * 31 + c.charCodeAt(0)) % 28;
    const base = (QR_HUE[qr] + h - 14 + 360) % 360;
    return { Icon: QR_ICONS[slug] ?? QrCode, ...g(base, (base + 22) % 360) };
  }
  const data = dataGroupOf(slug);
  if (data) {
    let h = 0;
    for (const c of slug) h = (h * 31 + c.charCodeAt(0)) % 28;
    const base = (DATA_HUE[data] + h - 14 + 360) % 360;
    return { Icon: DATA_ICONS[slug] ?? Table2, ...g(base, (base + 22) % 360) };
  }
  const office = officeGroupOf(slug);
  if (office) {
    let h = 0;
    for (const c of slug) h = (h * 31 + c.charCodeAt(0)) % 28;
    const base = (OFFICE_HUE[office] + h - 14 + 360) % 360;
    return { Icon: OFFICE_ICONS[slug] ?? FileText, ...g(base, (base + 22) % 360) };
  }
  const file = fileGroupOf(slug);
  if (file) {
    let h = 0;
    for (const c of slug) h = (h * 31 + c.charCodeAt(0)) % 28;
    const base = (FILE_HUE[file] + h - 14 + 360) % 360;
    return { Icon: FILE_ICONS[slug] ?? Archive, ...g(base, (base + 22) % 360) };
  }
  const text = textGroupOf(slug);
  if (text) {
    let h = 0;
    for (const c of slug) h = (h * 31 + c.charCodeAt(0)) % 28;
    const base = (TEXT_HUE[text] + h - 14 + 360) % 360;
    return { Icon: TEXT_ICONS[slug] ?? Type, ...g(base, (base + 22) % 360) };
  }
  const group = imageGroupOf(slug);
  if (group) {
    let h = 0;
    for (const c of slug) h = (h * 31 + c.charCodeAt(0)) % 36;
    const base = (IMAGE_HUE[group] + h - 18 + 360) % 360;
    return { Icon: IMAGE_ICONS[slug] ?? (group === "convert" ? ImageUp : ImageDown), ...g(base, (base + 24) % 360) };
  }
  // RULES describe PDF tools; elsewhere their substrings mislead ("design" is not "sign", "password" is not "word").
  const pdf = slug.includes("pdf");
  const rule = pdf ? RULES.find((r) => r.match.test(slug)) : undefined;
  if (rule) return { Icon: rule.Icon, ...g(rule.hue[0], rule.hue[1]) };
  let h = 0;
  for (const c of slug) h = (h * 31 + c.charCodeAt(0)) % 360;
  return { Icon: pdf ? FileText : (keywordIcon(slug) ?? Wrench), ...g(h, (h + 30) % 360) };
}
