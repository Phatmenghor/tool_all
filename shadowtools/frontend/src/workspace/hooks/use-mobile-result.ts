"use client";

import { useLayoutEffect, useRef } from "react";

interface MobileResultOptions {
  mobile: boolean;
  inputActive: boolean;
  result: unknown;
  onShowResult: () => void;
}

/** Move focus before the input is hidden. Leave users working elsewhere in place. */
export function useMobileResult({ mobile, inputActive, result, onShowResult }: MobileResultOptions) {
  const panel = useRef<HTMLDivElement>(null);
  const resultTab = useRef<HTMLButtonElement>(null);
  const previousResult = useRef(result);

  useLayoutEffect(() => {
    const fresh = result && result !== previousResult.current;
    if (result) previousResult.current = result;
    if (!fresh || !mobile || !inputActive) return;

    const active = document.activeElement;
    if (panel.current?.contains(active)) {
      resultTab.current?.focus();
    } else if (active && active !== document.body) {
      return;
    }
    onShowResult();
  }, [mobile, inputActive, result, onShowResult]);

  return { panel, resultTab };
}
