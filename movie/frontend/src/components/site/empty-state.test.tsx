import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { EmptyState } from "@/components/site/empty-state";

describe("EmptyState", () => {
  it("renders title, description and a retry button only when asked", () => {
    const plain = renderToStaticMarkup(<EmptyState title="Nothing here" description="Try later" />);
    expect(plain).toContain("Nothing here");
    expect(plain).toContain("Try later");
    expect(plain).not.toContain("Retry");

    const retry = renderToStaticMarkup(
      <EmptyState title="Oops" variant="error" onRetry={() => undefined} />,
    );
    expect(retry).toContain("Retry");
  });
});
