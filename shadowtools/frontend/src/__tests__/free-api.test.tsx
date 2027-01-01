import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Provider } from "react-redux";
import store from "@/redux/store";
import axios from "axios";
import { freeApiClient } from "@/features/free-api/services/free-api.service";
import type { ReactElement } from "react";
import { FreeApiScreen as FreeApi } from "@/features/free-api";
import operations from "@/features/free-api/free-api-contract.json";
import { expiryNotice, sampleFrom } from "@/features/free-api/components/ui";
import { I18nPreviewScope } from "@/context/i18n-provider";
import { translator } from "@/i18n";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

/** The screen reads the Redux store, so every render is wrapped in the real store. */
const show = (ui: ReactElement) => render(<Provider store={store}>{ui}</Provider>);

it("retains a unique deep link per method and route", () => {
  expect(operations.length).toBe(275);
  expect(new Set(operations.map((o) => o.id)).size).toBe(275);
  expect(new Set(operations.map((o) => o.method + o.path)).size).toBe(275);
});
it("opens the selected write without submitting it", async () => {
  const probe = vi.spyOn(axios, "get").mockResolvedValue({ status: 200 });
  const sender = vi.spyOn(freeApiClient, "request");
  window.history.replaceState(null, "", "/free-api/playground?op=post_api_v1_ecommerce_products");
  show(<FreeApi tab="playground" />);
  expect(((await screen.findByLabelText("Request JSON")) as HTMLTextAreaElement).value).toContain("price");
  expect(probe).toHaveBeenCalledTimes(1);
  expect(probe.mock.calls[0][0]).toMatch(/\/v3\/api-docs$/);
  expect(sender).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("API key"), { target: { value: "fixture" } });
  expect(location.href).not.toContain("fixture");
});
it("filters endpoints and keeps Khmer navigation", async () => {
  vi.spyOn(axios, "get").mockRejectedValue(new Error("offline"));
  show(
    <I18nPreviewScope locale="kh">
      <FreeApi tab="movie" />
    </I18nPreviewScope>,
  );
  fireEvent.change(screen.getByLabelText("ស្វែងរក API"), { target: { value: "/movie/movies/latest" } });
  expect(screen.getByRole("link", { name: translator("kh")("freeApi.admin.keys.movie") })).toHaveAttribute("aria-current", "page");
  expect(screen.getByText("/movie/movies/latest")).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
});

it("switches between the two APIs and previews the chosen endpoint", async () => {
  vi.spyOn(axios, "get").mockResolvedValue({ status: 200 });
  show(<FreeApi tab="" />);
  expect(screen.getByRole("link", { name: "E-commerce API" })).toHaveAttribute("href", "/free-api");
  expect(screen.getByRole("link", { name: "Movie API" })).toHaveAttribute("href", "/free-movie-api");
  expect(screen.queryByText("movie/movies")).toBeNull();
  expect(screen.getAllByRole("button", { name: "Send" })).toHaveLength(1);
  // the call is listed twice: pinned under Popular and in its own group
  const post = () => screen.getAllByRole("button", { name: /POST\s*\/ecommerce\/products$/ });
  expect(post()).toHaveLength(2);
  fireEvent.click(post()[0]);
  for (const button of post()) expect(button).toHaveAttribute("aria-current", "true");
  expect(screen.getAllByRole("button", { name: "Send" })).toHaveLength(1);
  expect(screen.getByLabelText("Request JSON")).toBeInTheDocument();
});

it("sends the real request with the API key header and records it in the history", async () => {
  vi.spyOn(axios, "get").mockResolvedValue({ status: 200 });
  const body = new Blob([JSON.stringify({ success: true, data: [{ id: 1, name: "Wireless Headphones" }] })], { type: "application/json" });
  const sender = vi.spyOn(freeApiClient, "request").mockResolvedValue({ status: 200, data: body, headers: {} });
  window.history.replaceState(null, "", "/free-api/playground?op=get_api_v1_ecommerce_products_all");
  show(<FreeApi tab="playground" />);
  fireEvent.change(await screen.findByLabelText("API key"), { target: { value: "my-secret" } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  await waitFor(() => expect(sender).toHaveBeenCalledTimes(1));
  const call = sender.mock.calls[0][0] as { method: string; headers: Record<string, string>; url: string };
  expect(call.method).toBe("GET");
  expect(call.headers["X-API-Key"]).toBe("my-secret");
  expect(call.url).toContain("/api/v1/ecommerce/products/all");
  expect(await screen.findByText(/^200 · /)).toBeInTheDocument();
  expect(screen.getByText(/GET \/api\/v1\/ecommerce\/products\/all · 200/)).toBeInTheDocument();
  expect(JSON.stringify(store.getState().freeApi.history)).not.toContain("my-secret");
  // the response also opens full screen, and closes again
  fireEvent.click(screen.getByRole("button", { name: "Full screen" }));
  const dialog = await screen.findByRole("dialog");
  expect(dialog.textContent).toContain("Wireless Headphones");
  fireEvent.keyDown(dialog, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});

it("creates a key with the 7 day default and shows the secret once", async () => {
  window.localStorage.setItem("accessToken", "t");
  const key = {
    id: 1,
    name: "demo",
    maskedKey: "****abcd",
    status: "ACTIVE",
    createdAt: "2026-01-01T00:00:00Z",
    expiresAt: "2026-01-08T00:00:00Z",
    remainingHours: 168,
    totalRequests: 0,
    records: 0,
  };
  const get = vi.spyOn(axios.Axios.prototype, "request").mockImplementation(async (config) => ({
    status: 200,
    headers: {},
    config,
    data: { data: config.method === "post" ? { ...key, secret: "top-secret-value" } : [] },
  }));
  show(<FreeApi tab="my-keys" />);
  fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "demo" } });
  expect(screen.getByLabelText("Retention")).toHaveTextContent("7 days");
  fireEvent.click(screen.getByRole("button", { name: "Create API Key" }));
  expect(await screen.findByText(/top-secret-value/)).toBeInTheDocument();
  const posted = get.mock.calls.map((c) => c[0]).find((c) => c.method === "post");
  expect(typeof posted!.data === "string" ? JSON.parse(posted!.data) : posted!.data).toMatchObject({ name: "demo", retentionDays: 7 });
  fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
  expect(screen.queryByText(/top-secret-value/)).toBeNull();
  expect(JSON.stringify(store.getState().freeApi.keys)).not.toContain("top-secret-value");
});

it("generates new sample values but keeps ids, status and links", () => {
  const sample = sampleFrom({ id: 1, name: "Phone", price: 9.5, stock: 4, status: "ACTIVE", brandId: 3, active: true }) as Record<
    string,
    unknown
  >;
  expect(sample.id).toBe(1);
  expect(sample.status).toBe("ACTIVE");
  expect(sample.brandId).toBe(3);
  expect(typeof sample.price).toBe("number");
  expect(Number.isInteger(sample.stock)).toBe(true);
  expect(String(sample.name)).toMatch(/^Phone \d+$/);
});

it("words the expiry warnings", () => {
  const t = translator("en");
  expect(expiryNotice("IN_1_HOUR", t)).toContain("1 hour");
  expect(expiryNotice("IN_1_DAY", t)).toContain("1 day");
  expect(expiryNotice("IN_3_DAYS", t)).toContain("3 days");
  expect(expiryNotice(null, t)).toBe("");
});

it("shows the request as it would be sent on the Code tab", async () => {
  vi.spyOn(axios, "get").mockResolvedValue({ status: 200 });
  window.history.replaceState(null, "", "/free-api/playground?op=post_api_v1_ecommerce_products");
  show(<FreeApi tab="playground" />);
  fireEvent.change(await screen.findByLabelText("Request JSON"), { target: { value: '{"name":"Desk"}' } });
  fireEvent.click(screen.getByRole("tab", { name: "Code" }));
  const [url, json] = Array.from(screen.getByRole("tabpanel").querySelectorAll("pre"), (pre) => pre.textContent);
  expect(url).toMatch(/^http.*\/api\/v1\/ecommerce\/products/);
  expect(json).toBe('{\n  "name": "Desk"\n}');
  expect(screen.getByRole("tabpanel").textContent).not.toContain("curl");
});

it("lists every filter in the Code URL, empty until filled in", async () => {
  vi.spyOn(axios, "get").mockResolvedValue({ status: 200 });
  window.history.replaceState(null, "", "/free-api/playground?op=get_api_v1_ecommerce_products");
  show(<FreeApi tab="playground" />);
  fireEvent.change(await screen.findByLabelText("search"), { target: { value: "desk" } });
  fireEvent.click(screen.getByRole("tab", { name: "Code" }));
  const url = new URL(screen.getByRole("tabpanel").querySelector("pre")!.textContent!);
  expect(url.searchParams.get("search")).toBe("desk");
  expect(url.searchParams.get("categoryId")).toBe("");
  expect(url.search).toContain("&brandId=&");
});

it("keeps full screen off until there is a response", async () => {
  vi.spyOn(axios, "get").mockResolvedValue({ status: 200 });
  window.history.replaceState(null, "", "/free-api/playground");
  show(<FreeApi tab="playground" />);
  expect(await screen.findByRole("button", { name: "Full screen" })).toBeDisabled();
});

it("shows no body editor, and sends none, for a call that takes no body", async () => {
  vi.spyOn(axios, "get").mockResolvedValue({ status: 200 });
  const answer = new Blob([JSON.stringify({ success: true, data: null })], { type: "application/json" });
  const sender = vi.spyOn(freeApiClient, "request").mockResolvedValue({ status: 200, data: answer, headers: {} });
  window.history.replaceState(null, "", "/free-api/playground?op=post_api_v1_sandbox_reset_movie");
  show(<FreeApi tab="playground" />);
  expect(await screen.findByText("No body needed")).toBeInTheDocument();
  expect(screen.queryByLabelText("Request JSON")).toBeNull();
  expect(screen.getByText("Press Send to see the answer here.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  expect(await screen.findByText("No data returned")).toBeInTheDocument();
  const call = sender.mock.calls[0][0] as { data?: unknown; headers: Record<string, string> };
  expect(call.data).toBeUndefined();
  expect(call.headers["Content-Type"]).toBeUndefined();
});

it("shows the main filters first and the rest on request", async () => {
  vi.spyOn(axios, "get").mockResolvedValue({ status: 200 });
  window.history.replaceState(null, "", "/free-api/playground?op=get_api_v1_ecommerce_products");
  show(<FreeApi tab="playground" />);
  expect(await screen.findByLabelText("search")).toBeInTheDocument();
  expect(screen.queryByLabelText("startDate")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /More filters/ }));
  fireEvent.change(screen.getByLabelText("startDate"), { target: { value: "2026-01-01" } });
  fireEvent.click(screen.getByRole("button", { name: "Fewer filters" }));
  // a filled filter is still in view
  expect(screen.getByLabelText("startDate")).toHaveValue("2026-01-01");
  expect(screen.queryByLabelText("endDate")).not.toBeInTheDocument();
});
