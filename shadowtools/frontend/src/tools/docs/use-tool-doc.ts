import { useEffect, useState } from "react";
import { loadToolDoc } from "./family-loader";
import type { ToolDoc } from "./types";

export function useToolDoc(initial: ToolDoc) {
  const [loaded, setLoaded] = useState<ToolDoc>();
  useEffect(() => {
    let active = true;
    loadToolDoc(initial.slug)
      .then((doc) => {
        if (active) setLoaded(doc);
      })
      .catch(() => {
        // Keep database content available if the family chunk fails to load.
      });
    return () => {
      active = false;
    };
  }, [initial.slug]);
  return loaded?.slug === initial.slug ? loaded : initial;
}
