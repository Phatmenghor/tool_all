/* 58 Image Conversion, Compression, Editing, Filtering & Composition Tools (HEIC remains SERVER_PYTHON). */
import catalog from "../../../../../shadowtools-backend/src/main/resources/catalog/image-tools.json";
import { xkitEngine } from "../shared/xkit";
import { COMPRESS_HANDLERS } from "./compress";
import { COMPOSE_HANDLERS } from "./compose";
import { CONVERT_HANDLERS } from "./convert";
import { FILTER_HANDLERS } from "./filters";
import { PRIVACY_HANDLERS } from "./privacy";
import { TRANSFORM_HANDLERS } from "./transform";

export const IMAGE_ENGINES = xkitEngine(catalog, {
  ...CONVERT_HANDLERS,
  ...COMPRESS_HANDLERS,
  ...TRANSFORM_HANDLERS,
  ...FILTER_HANDLERS,
  ...PRIVACY_HANDLERS,
  ...COMPOSE_HANDLERS,
});
