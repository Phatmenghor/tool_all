import { AdPlacement, MovieStatus, Status, UserRole } from "./status";

export const STATUS_FILTER = [
  { value: Status.ALL, label: "All Status" },
  { value: Status.ACTIVE, label: "Active" },
  { value: Status.INACTIVE, label: "Inactive" },
];

export const STATUS_OPTIONS = [
  { value: Status.ACTIVE, label: "Active" },
  { value: Status.INACTIVE, label: "Inactive" },
];

export const USER_ROLE_FILTER = [
  { value: UserRole.ALL, label: "All Roles" },
  { value: UserRole.ADMIN, label: "Admin" },
  { value: UserRole.EDITOR, label: "Editor" },
  { value: UserRole.USER, label: "User" },
];

export const USER_ROLE_OPTIONS = USER_ROLE_FILTER.filter((r) => r.value !== UserRole.ALL);

export const MOVIE_STATUS_FILTER = [
  { value: MovieStatus.ALL, label: "All Status" },
  { value: MovieStatus.DRAFT, label: "Draft" },
  { value: MovieStatus.PUBLISHED, label: "Published" },
  { value: MovieStatus.ARCHIVED, label: "Archived" },
];

export const MOVIE_STATUS_OPTIONS = MOVIE_STATUS_FILTER.filter((s) => s.value !== MovieStatus.ALL);

export const AD_PLACEMENT_FILTER = [
  { value: AdPlacement.ALL, label: "All Placements" },
  { value: AdPlacement.HOME_HERO_BANNER, label: "Home - hero banner" },
  { value: AdPlacement.HOME_INLINE, label: "Home - inline" },
  { value: AdPlacement.BROWSE_SIDEBAR, label: "Browse - sidebar" },
  { value: AdPlacement.MOVIE_DETAIL_TOP, label: "Movie page - top" },
  { value: AdPlacement.MOVIE_DETAIL_SIDEBAR, label: "Movie page - sidebar" },
  { value: AdPlacement.PLAYER_PREROLL, label: "Player - pre-roll" },
];

export const AD_PLACEMENT_OPTIONS = AD_PLACEMENT_FILTER.filter((p) => p.value !== AdPlacement.ALL);

export const VIDEO_PROVIDER_OPTIONS = [
  { value: "YOUTUBE", label: "YouTube" },
  { value: "VIMEO", label: "Vimeo" },
  { value: "EXTERNAL_EMBED", label: "External embed (allow-listed host)" },
  { value: "DIRECT_MP4", label: "Direct MP4 / WebM" },
  { value: "HLS", label: "HLS (.m3u8)" },
];
