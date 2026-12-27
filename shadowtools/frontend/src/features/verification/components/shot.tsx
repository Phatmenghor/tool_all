"use client";
/* One evidence screenshot, loaded with the admin's token. `version` reloads it when the file changes. */
import { useEffect, useState } from "react";
import { fetchScreenshot } from "../verification";

export function Shot({ path, version }: { path: string; version?: string }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let made: string | undefined;
    let live = true;
    fetchScreenshot(path)
      .then((blob) => {
        if (live) setUrl((made = URL.createObjectURL(blob)));
      })
      .catch(() => live && setUrl(undefined));
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [path, version]);
  // eslint-disable-next-line @next/next/no-img-element -- an authenticated blob, not a public asset
  return url ? <img src={url} alt={path.split("/").slice(-2).join(" ")} className="w-full rounded-lg border" /> : null;
}
