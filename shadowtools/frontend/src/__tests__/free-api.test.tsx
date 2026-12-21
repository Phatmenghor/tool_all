import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import FreeApi from "@/components/free-api";
import operations from "@/components/free-api-contract.json";

afterEach(()=>{vi.unstubAllGlobals();window.history.replaceState(null,"","/")});

it("retains a unique deep link per method and route",()=>{
  expect(operations.length).toBe(273);
  expect(new Set(operations.map(o=>o.id)).size).toBe(273);
  expect(new Set(operations.map(o=>o.method+o.path)).size).toBe(273);
});
it("opens the selected write without submitting it",async()=>{
  const fetcher=vi.fn().mockResolvedValue({ok:true});
  vi.stubGlobal("fetch",fetcher);
  window.history.replaceState(null,"","/free-api/playground?op=post_api_v1_ecommerce_products");
  render(<FreeApi tab="playground" kh={false}/>);
  expect((await screen.findByLabelText("Request JSON") as HTMLTextAreaElement).value).toContain("price");
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0][0]).toMatch(/\/v3\/api-docs$/);
  fireEvent.change(screen.getByLabelText("API key"),{target:{value:"fixture"}});
  expect(location.href).not.toContain("fixture");
});
it("filters endpoints and keeps Khmer navigation",async()=>{
  vi.stubGlobal("fetch",vi.fn().mockRejectedValue(new Error("offline")));
  render(<FreeApi tab="docs" kh/>);
  fireEvent.change(screen.getByLabelText("Search endpoints"),{target:{value:"/movie/movies/latest"}});
  expect(screen.getByText("ឯកសារ")).toBeInTheDocument();
  expect(screen.getByText("movie/movies/latest")).toBeInTheDocument();
  await waitFor(()=>expect(screen.getByRole("alert")).toBeInTheDocument());
});
