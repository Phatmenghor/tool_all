/* Audio and video family: a dark studio with a player, a waveform or picture timeline with in / out handles, a settings panel and real downloads. */
import { createElement } from "react";
import { registerToolScreen } from "../registry";
import { MEDIA_CONFIG } from "../media/media-config";
import { MediaStudio } from "../media/media-studio";
import type { LayoutProps } from "../lib/types";

const Layout = (props: LayoutProps) => createElement(MediaStudio, props);

for (const slug of Object.keys(MEDIA_CONFIG)) registerToolScreen(slug, { layout: "file-batch", Layout });
