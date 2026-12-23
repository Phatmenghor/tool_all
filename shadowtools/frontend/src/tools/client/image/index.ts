import type { ToolParams } from "../shared/params";
/* Client Image Tools. */
import category from "../specs/image-tools.json";
import { xkitEngine } from "../shared/xkit";
import { runWithImageProgress } from "./common";
import { COMPRESS_HANDLERS } from "./compress";
import { COMPOSE_HANDLERS } from "./compose";
import { CONVERT_HANDLERS } from "./convert";
import { EDITOR_HANDLERS } from "./editor";
import { PRIVACY_HANDLERS } from "./privacy";
import { TRANSFORM_HANDLERS } from "./transform";

const RAW_IMAGE_HANDLERS = {
  ...CONVERT_HANDLERS,
  ...COMPRESS_HANDLERS,
  ...TRANSFORM_HANDLERS,
  ...EDITOR_HANDLERS,
  ...PRIVACY_HANDLERS,
  ...COMPOSE_HANDLERS,
};

const IMAGE_HANDLERS = Object.fromEntries(
  Object.entries(RAW_IMAGE_HANDLERS).map(([slug, fn]) => [
    slug,
    (p: ToolParams, files: File[], onProgress?: (pct: number, detail?: string) => void) =>
      runWithImageProgress(onProgress, () => fn(p, files)),
  ]),
);

export const IMAGE_ENGINES = xkitEngine(category, IMAGE_HANDLERS);
