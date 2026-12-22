import { describe, expect, it } from "vitest";
import type { Classification } from "@/features/shared/classification";
import type { Movie } from "@/features/movies";
import { classificationText, movieClassifications } from "@/lib/localized-catalog";

const movie = {
  category: "Action",
  category_km: "សកម្មភាព",
  movie_type: "Film",
  movie_type_km: null,
  group: null,
  group_km: null,
} as Movie;

describe("localized catalog", () => {
  it("prefers Khmer names and falls back to English", () => {
    expect(movieClassifications(movie, "km")).toEqual({
      category: "សកម្មភាព",
      movieType: "Film",
      group: null,
    });
    expect(movieClassifications(movie, "en").category).toBe("Action");
  });

  it("localizes a classification", () => {
    const c = { name: "Drama", name_km: "ល្ខោន" } as Classification;
    expect(classificationText(c, "km")).toBe("ល្ខោន");
    expect(classificationText({ ...c, name_km: null }, "km")).toBe("Drama");
    expect(classificationText(c, "en")).toBe("Drama");
  });
});
