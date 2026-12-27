import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

const popular = vi.hoisted(() => vi.fn());
const trending = vi.hoisted(() => vi.fn());
vi.mock("@/features/tool-usage/store/thunks/tool-usage-thunks", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  fetchPopularTools: popular,
  fetchTrendingTools: trending,
}));
const lookup = vi.hoisted(() => vi.fn());
vi.mock("@/utils/axios", () => ({ axiosClient: { post: lookup } }));
vi.mock("@/components/site/favorite-tool-button", () => ({ FavoriteToolButton: () => null }));

import { PopularTools, TrendingTools } from "@/features/tool-usage/components/popular-tools";

const tool = (slug: string, name: string) =>
  ({
    id: slug,
    code: slug,
    name,
    slug,
    categorySlug: "pdf-tools",
    categoryName: "PDF",
    status: "READY",
    usable: true,
    shortDescription: `${name} description`,
  }) as never;
const item = (rank: number, slug: string, name: string, views: number, g: number | null = null) => ({
  rank,
  slug,
  name,
  categorySlug: "pdf-tools",
  views,
  previousViews: 1,
  growthPercent: g,
});

beforeEach(() => {
  popular.mockReset();
  trending.mockReset();
  lookup.mockReset();
  lookup.mockResolvedValue({ data: { data: { content: [] } } });
});

describe("PopularTools / TrendingTools", () => {
  it("ranks tools by real usage, with views, using the localized tool from the page's list", async () => {
    popular.mockResolvedValue([item(1, "merge-pdf", "Merge PDF", 90), item(2, "split-pdf", "Split PDF", 40)]);
    render(<PopularTools tools={[tool("merge-pdf", "Merge PDF (localized)")]} fallback={[tool("zip", "Zip")]} />);
    expect(screen.getByText("Zip")).toBeInTheDocument(); // the default list until usage data arrives
    expect(await screen.findByTestId("popular-tools")).toBeInTheDocument();
    expect(screen.queryByText("Zip")).not.toBeInTheDocument();
    expect(screen.getByText("Merge PDF (localized)")).toBeInTheDocument();
    expect(screen.getByText("Split PDF")).toBeInTheDocument(); // unknown to the list and the lookup: the English usage name
    expect(lookup).toHaveBeenCalledTimes(1); // only the tool no list has is looked up
    expect(lookup).toHaveBeenCalledWith("/api/v1/public/tools/all", { search: "split-pdf", pageNo: 1, pageSize: 5 }, expect.anything());
    expect(screen.getByText("#1")).toBeInTheDocument();
    expect(screen.getByText(/90 views/)).toBeInTheDocument();
    expect(popular).toHaveBeenCalledWith({ days: 30, limit: 8 });
  });

  it("uses the looked-up tool (localized name and description) for one the lists do not have", async () => {
    popular.mockResolvedValue([item(1, "split-pdf", "Split PDF", 40)]);
    lookup.mockResolvedValue({ data: { data: { content: [tool("split-pdf", "Split PDF (found)")] } } });
    render(<PopularTools tools={[]} fallback={[]} />);
    expect(await screen.findByText("Split PDF (found)")).toBeInTheDocument();
    expect(screen.getByText("Split PDF (found) description")).toBeInTheDocument();
  });

  it("keeps the default popular list while there is no usage yet", async () => {
    popular.mockResolvedValue([]);
    render(<PopularTools fallback={[tool("zip", "Zip")]} />);
    await waitFor(() => expect(popular).toHaveBeenCalled());
    expect(screen.getByText("Zip")).toBeInTheDocument();
    expect(screen.queryByTestId("popular-tools")).not.toBeInTheDocument();
  });

  it("trending shows growth and hides completely when nothing is growing", async () => {
    trending.mockResolvedValue([item(1, "compress-pdf", "Compress PDF", 30, 200)]);
    const { unmount } = render(<TrendingTools tools={[]} />);
    expect(await screen.findByTestId("trending-tools")).toHaveTextContent("+200%");
    expect(screen.getByText("Trending now")).toBeInTheDocument();
    unmount();
    trending.mockResolvedValue([]);
    const { container } = render(<TrendingTools />);
    await waitFor(() => expect(trending).toHaveBeenCalledTimes(2));
    expect(container).toBeEmptyDOMElement();
  });
});
