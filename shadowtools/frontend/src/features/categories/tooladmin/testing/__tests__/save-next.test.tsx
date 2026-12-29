// @vitest-environment jsdom
/* Save & Next against a fake server that filters, sorts and pages like the real one. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { TOOL_DEFAULT_FILTERS } from "../../store/slice/tooladmin-slices";
import { useTestingTools } from "../use-testing-tools";
import { toToolRow, type TestingRow, type ToolRow } from "../testing.model";

const api = vi.hoisted(() => ({ fetchTestingTools: vi.fn(), fetchTestingStats: vi.fn() }));
vi.mock("../testing.service", () => ({ ...api, isStaleVersion: () => false }));
const toast = vi.hoisted(() => ({ info: vi.fn(), error: vi.fn(), success: vi.fn(), warning: vi.fn() }));
vi.mock("@/components/shared/common/show-toast", () => ({ showToast: toast }));
const dispatch = vi.hoisted(() => vi.fn());
vi.mock("@/redux/store", async (original) => ({ ...(await original<object>()), useAppDispatch: () => dispatch }));
vi.mock("@/hooks/use-router", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const SIZE = 3;
let tools: TestingRow[];

const make = (n: number) =>
  ({ toolId: `t${n}`, slug: `tool-${n}`, name: `Tool ${n}`, manualStatus: "NOT_TESTED", version: 0 }) as TestingRow;

/** The fake list endpoint: the NEED_MY_REVIEW quick filter, name sorting and paging. */
function serve(body: Record<string, unknown>) {
  const all = body.quickFilter === "NEED_MY_REVIEW" ? tools.filter((t) => t.manualStatus === "NOT_TESTED") : [...tools];
  all.sort((a, b) => a.name.localeCompare(b.name) * (body.sortDirection === "DESC" ? -1 : 1));
  const size = body.pageSize as number;
  const pageNo = body.pageNo as number;
  return {
    content: all.slice((pageNo - 1) * size, pageNo * size).map(toToolRow),
    pageNo,
    pageSize: size,
    totalElements: all.length,
    totalPages: Math.ceil(all.length / size),
  };
}

function setup(quickFilter: string, pageNo = 1, sortDirection = "ASC") {
  const sort = { sortBy: "name", sortDirection };
  const reload = vi.fn();
  const load = () => {
    const page = serve({ quickFilter, pageNo, pageSize: SIZE, ...sort });
    return { content: page.content as ToolRow[], totalPages: page.totalPages };
  };
  const hook = renderHook(
    (list: { content: ToolRow[]; totalPages: number }) =>
      useTestingTools({
        filters: { ...TOOL_DEFAULT_FILTERS, quickFilter, pageNo, pageSize: SIZE },
        search: "",
        sort,
        loading: false,
        reload,
        ...list,
      }),
    { initialProps: load() },
  );
  const open = (id: string) => act(() => hook.result.current.openSheet(id));
  const step = (direction: 1 | -1 = 1) => act(() => hook.result.current.step(direction));
  const current = () => hook.result.current.sheet?.id;
  /** What saving does on the server; the table row is patched but stays listed until a reload. */
  const review = (id: string) => {
    tools.find((t) => t.toolId === id)!.manualStatus = "PASSED";
  };
  return { open, step, current, review, reload, refresh: () => hook.rerender(load()) };
}

const pageChanges = () => dispatch.mock.calls.map(([a]) => a).filter((a) => String(a.type).endsWith("setPageNo"));

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchTestingStats.mockResolvedValue({});
  api.fetchTestingTools.mockImplementation(async (body) => serve(body));
  tools = [1, 2, 3, 4, 5, 6, 7, 8].map(make);
});

describe("Save & Next", () => {
  it("takes the neighbour in the sorted list without asking the server", async () => {
    const s = setup("ALL", 1, "DESC");
    s.open("t8");
    await s.step();
    expect(s.current()).toBe("t7");
    await s.step(-1);
    expect(s.current()).toBe("t8");
    expect(api.fetchTestingTools).not.toHaveBeenCalled();
  });

  it("goes to the next page from the last row, never back to the top of this one", async () => {
    const s = setup("ALL");
    s.open("t3"); // opened directly: the rows above it were never shown in the drawer
    await s.step();
    expect(s.current()).toBe("t4");
    expect(pageChanges()).toEqual([expect.objectContaining({ payload: 2 })]);
    expect(api.fetchTestingTools).toHaveBeenLastCalledWith(
      expect.objectContaining({ quickFilter: "ALL", sortBy: "name", sortDirection: "ASC", pageNo: 2 }),
    );
  });

  it("opens the tool that moved up when the reviewed one left the filtered list", async () => {
    const s = setup("NEED_MY_REVIEW");
    s.open("t3");
    s.review("t3");
    await s.step();
    expect(s.current()).toBe("t4");
    expect(s.reload).toHaveBeenCalled();
    expect(pageChanges()).toEqual([]);
  });

  it("moves on through every eligible tool across page boundaries, skipping reviewed ones", async () => {
    tools[4].manualStatus = "PASSED"; // t5 is not eligible
    const s = setup("NEED_MY_REVIEW");
    s.open("t1");
    const visited = ["t1"];
    for (let i = 0; i < 6; i++) {
      s.review(s.current()!);
      await s.step();
      s.refresh();
      visited.push(s.current()!);
    }
    expect(visited).toEqual(["t1", "t2", "t3", "t4", "t6", "t7", "t8"]);
  });

  it("says so at the very end", async () => {
    const s = setup("ALL", 3);
    s.open("t8");
    await s.step();
    expect(s.current()).toBe("t8");
    expect(toast.info).toHaveBeenCalledTimes(1);
  });

  it("goes back to the last row of the previous page", async () => {
    const s = setup("ALL", 2);
    s.open("t4");
    await s.step(-1);
    expect(s.current()).toBe("t3");
    expect(pageChanges()).toEqual([expect.objectContaining({ payload: 1 })]);
  });
});
