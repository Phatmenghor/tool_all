import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AppImage } from "@/components/custom/app-image";
import { NO_IMAGE_SRC } from "@/lib/files";

describe("AppImage", () => {
  it("renders a stored image in the requested size with a srcset", () => {
    const html = renderToStaticMarkup(
      <AppImage src="/media/p/2026-01/id" alt="Poster" size="md" responsive />,
    );
    expect(html).toContain('src="/media/p/2026-01/id?size=md"');
    expect(html).toContain("size=sm 160w");
    expect(html).toContain('alt="Poster"');
  });

  it("falls back to the placeholder when there is no source", () => {
    const html = renderToStaticMarkup(<AppImage src={null} alt="Nothing" />);
    expect(html).toContain(`src="${NO_IMAGE_SRC}"`);
    expect(html).not.toContain("srcSet");
  });

  it("does not add a srcset for external urls", () => {
    const html = renderToStaticMarkup(
      <AppImage src="https://x.test/a.png" alt="x" responsive />,
    );
    expect(html).toContain('src="https://x.test/a.png"');
    expect(html).not.toContain("srcset");
  });
});
