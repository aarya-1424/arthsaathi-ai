import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("./supabase", () => ({ supabase: { auth: { getSession: async () => ({ data: { session: { access_token: "t" } } }) } } }));

import { api, ApiError, setApiOverride } from "./api";

beforeEach(() => setApiOverride(null));
afterEach(() => vi.unstubAllGlobals());

test("a real 'deleted, nothing to send back' answer (204) is a success, not an error", async () => {
  // A real browser Response with no body: reading it as JSON would throw.
  vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 204 })));
  await expect(api("/transactions/1", { method: "DELETE" })).resolves.toBeUndefined();
});

test("a normal answer is returned as data", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ok: 1 }), { status: 200 })));
  await expect(api("/thing")).resolves.toEqual({ ok: 1 });
});

test("a server error becomes a friendly ApiError with the server's message", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ detail: "Please sign in to continue." }), { status: 401 })));
  await expect(api("/thing")).rejects.toMatchObject({ status: 401, message: "Please sign in to continue." });
  await expect(api("/thing")).rejects.toBeInstanceOf(ApiError);
});

test("no internet becomes a friendly message", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
  await expect(api("/thing")).rejects.toMatchObject({ status: 0, message: "Could not reach ArthSaathi. Please check your internet and try again." });
});

test("the demo's pretend server answers instead of the network, including deletes", async () => {
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  setApiOverride(async (path, init) => new Response(init.method === "DELETE" ? null : JSON.stringify({ path }), { status: init.method === "DELETE" ? 204 : 200 }));
  await expect(api("/goals")).resolves.toEqual({ path: "/api/goals" });
  await expect(api("/goals/1", { method: "DELETE" })).resolves.toBeUndefined();
  expect(fetchMock).not.toHaveBeenCalled();
});
