/** Seek control messages for the media stage. */
export const playbackMessages = {
  en: {
    seek: "Playback position",
    position: (elapsed: string, total: string) => `${elapsed} of ${total}`,
  },
  kh: {
    seek: "ទីតាំងចាក់មេឌៀ",
    position: (elapsed: string, total: string) => `${elapsed} ក្នុងចំណោម ${total}`,
  },
};
