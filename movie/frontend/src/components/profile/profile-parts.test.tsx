import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ProfileAvatar } from "@/components/profile/profile-parts";

describe("ProfileAvatar", () => {
  it("shows initials as the fallback", () => {
    const html = renderToStaticMarkup(<ProfileAvatar name="Ada Lovelace" />);
    expect(html).toContain("AL");
  });
});
