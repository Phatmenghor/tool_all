/** Helpers for api contract. */
export interface ApiErrorPayload {
  errorCode?: string;
  message?: string;
  errors?: Record<string, string>;
}

export interface Paged<T> {
  content: T[];
  pageNo: number;
  pageSize: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
  hasNext: boolean;
  hasPrevious: boolean;
}

export interface SelectOption<T = string> {
  label: string;
  value: T;
  disabled?: boolean;
}
