/* Video Tools that run in the browser (the media library is loaded only when one of them is used). */
import { pickSlugs } from "../shared/report";
import { CLIENT_CATEGORY_SLUGS } from "../slugs";
import { videoCompressor, videoFormatConverter, videoMute, videoResizer, videoRotate, videoToAudio, videoTrimmer } from "./convert";
import { videoMerger, videoSpeed } from "./compose";
import { withBatch } from "../shared/batch";
import { videoToGif } from "./gif";

export const VIDEO_ENGINES = pickSlugs(
  {
    "video-format-converter": withBatch(videoFormatConverter),
    "video-compressor-target-size": withBatch(videoCompressor),
    "video-trimmer-cutter": withBatch(videoTrimmer),
    "video-merger-concatenator": videoMerger,
    "video-resizer-aspect-ratio-cropper": withBatch(videoResizer),
    "video-to-audio-extractor": withBatch(videoToAudio),
    "video-mute-remove-audio": withBatch(videoMute),
    "video-to-gif-converter": withBatch(videoToGif),
    "video-speed-changer": withBatch(videoSpeed),
    "video-rotate-flip-editor": withBatch(videoRotate),
  },
  CLIENT_CATEGORY_SLUGS["video-tools"],
);
