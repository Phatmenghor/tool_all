/* Image tools: one dark studio (stage, tool rail, live options, filmstrip) for the whole catalog. */
import { createElement } from "react";
import { registerCatalogScreen, registerToolScreen } from "../registry";
import type { LayoutProps } from "../lib/types";
import { ImageStudioLayout } from "../studio/image-studio";
import { IMAGE_TOOL_SLUGS } from "../studio/image-tool-config";

const Studio = (p: LayoutProps) => createElement(ImageStudioLayout, p);

registerCatalogScreen("image-tools", { layout: "file-batch", Layout: Studio });
for (const slug of IMAGE_TOOL_SLUGS) registerToolScreen(slug, { layout: "file-batch", Layout: Studio });
