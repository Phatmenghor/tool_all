"use client";

import { useEffect, useLayoutEffect, useRef } from "react";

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

/** Height of the sticky site header that would cover the top of the workspace. */
const HEADER = 64;

/** After a run, scroll a workspace that is partly off screen back so its result or error can be read. */
export function useResultInView(result: unknown) {
  const shell = useRef<HTMLElement>(null);
  const previous = useRef(result);

  useEffect(() => {
    const fresh = result && result !== previous.current;
    previous.current = result;
    const element = shell.current;
    if (!fresh || !element) return;
    const box = element.getBoundingClientRect();
    // At the very top of the page nothing has scrolled away, so a tool that generates on load stays put.
    if (box.top < HEADER || (window.scrollY > 0 && box.bottom > window.innerHeight)) element.scrollIntoView?.({ block: "nearest" });
  }, [result]);

  return shell;
}
