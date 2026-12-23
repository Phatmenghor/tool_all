"use client";

import { useLayoutEffect, useRef } from "react";

/** A ref that always holds the latest value (updated after each commit). Read it in handlers and effects, not in render. */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}
