export enum Status {
  ALL = "ALL",
  ACTIVE = "ACTIVE",
  INACTIVE = "INACTIVE",
}

export enum ModalMode {
  CREATE_MODE = "create",
  UPDATE_MODE = "update",
}

export enum UserRole {
  ALL = "ALL",
  ADMIN = "ADMIN",
  EDITOR = "EDITOR",
  USER = "USER",
}

export enum MovieStatus {
  ALL = "ALL",
  DRAFT = "DRAFT",
  PUBLISHED = "PUBLISHED",
  ARCHIVED = "ARCHIVED",
}

export enum VideoProvider {
  YOUTUBE = "YOUTUBE",
  VIMEO = "VIMEO",
  EXTERNAL_EMBED = "EXTERNAL_EMBED",
  DIRECT_MP4 = "DIRECT_MP4",
  HLS = "HLS",
}

export enum VideoSourceType {
  MOVIE = "MOVIE",
  TRAILER = "TRAILER",
}

export enum AdPlacement {
  ALL = "ALL",
  HOME_HERO_BANNER = "HOME_HERO_BANNER",
  HOME_INLINE = "HOME_INLINE",
  BROWSE_SIDEBAR = "BROWSE_SIDEBAR",
  MOVIE_DETAIL_TOP = "MOVIE_DETAIL_TOP",
  MOVIE_DETAIL_SIDEBAR = "MOVIE_DETAIL_SIDEBAR",
  PLAYER_PREROLL = "PLAYER_PREROLL",
}

export enum AdType {
  IMAGE_BANNER = "IMAGE_BANNER",
  VIDEO = "VIDEO",
}
