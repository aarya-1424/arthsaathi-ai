import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";

const auth = vi.hoisted(() => ({ getSession: vi.fn(), onAuthStateChange: vi.fn(), signOut: vi.fn() }));
vi.mock("../lib/supabase", () => ({ authConfigured: true, supabase: { auth } }));

import App from "../App";

const assign = vi.fn();
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
  // The demo must never reach the real server or use a login.
  fetchMock = vi.fn(async () => {
    throw new Error("the demo must not call the network");
  });
  vi.stubGlobal("fetch", fetchMock);
  Object.defineProperty(window, "location", { configurable: true, value: { ...window.location, assign, pathname: "/demo", search: "", hash: "" } });
});

function openDemo() {
  window.history.replaceState(null, "", "/demo");
  return render(<App />);
}

test("the demo opens the full app for a sample person, with a clear demo notice", async () => {
  openDemo();
  expect(await screen.findByRole("heading", { level: 1, name: "Rahul" })).toBeInTheDocument();
  const notice = screen.getByRole("region", { name: "Demo" });
  expect(within(notice).getByText("You're viewing a demo")).toBeInTheDocument();
  expect(within(notice).getByText(/every number is sample data/)).toBeInTheDocument();
  expect(fetchMock).not.toHaveBeenCalled();
  expect(auth.getSession).not.toHaveBeenCalled();
});

test("every feature has sample data: overview, insights, AI insights, goals, chart and next steps", async () => {
  openDemo();
  expect(await screen.findByRole("region", { name: "This month" })).toBeInTheDocument();
  expect(await screen.findByText("Written by AI")).toBeInTheDocument();
  expect(screen.getByText(/In the demo these are sample AI insights/)).toBeInTheDocument();
  expect(screen.getByText("Emergency fund")).toBeInTheDocument();
  expect(screen.getByRole("img", { name: /last 6 months/ })).toBeInTheDocument();
  const panel = screen.getByRole("complementary", { name: "Saathi panel" });
  expect(await within(panel).findByText(/Suggested by AI/)).toBeInTheDocument();
});

test("visitors can move around and try things, and it all stays in the browser", async () => {
  const user = userEvent.setup();
  openDemo();
  await screen.findByRole("heading", { level: 1, name: "Rahul" });

  await user.click(screen.getAllByRole("link", { name: "My Money" })[0]);
  expect(await screen.findByRole("heading", { level: 1, name: "My Money" })).toBeInTheDocument();
  expect(await screen.findAllByText("Room rent")).not.toHaveLength(0);

  await user.click(screen.getAllByRole("link", { name: "Udhaar" })[0]);
  expect(await screen.findByRole("region", { name: "Sharma Kirana Store notebook" })).toBeInTheDocument();

  await user.click(screen.getAllByRole("link", { name: "Goals" })[0]);
  expect(await screen.findByText("Sister's college fees")).toBeInTheDocument();

  await user.click(screen.getAllByRole("link", { name: "Profile" })[0]);
  expect(await screen.findByRole("heading", { level: 1, name: "Your profile" })).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Settings" }));
  expect(await screen.findByRole("heading", { level: 1, name: "Settings" })).toBeInTheDocument();
  expect(await screen.findByRole("switch", { name: "AI insights" })).toHaveAttribute("aria-checked", "true");
  // The demo has no real account: no password to change and nothing to delete.
  expect(screen.queryByRole("button", { name: "Change password" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Delete my account" })).not.toBeInTheDocument();
  expect(screen.getByText(/there is no account to delete/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Download everything" })).toBeInTheDocument();
  expect(screen.getAllByText("Demo account").length).toBeGreaterThan(0);
  expect(fetchMock).not.toHaveBeenCalled();
});

test("'Create my account' goes to sign-up and 'Leave demo' goes back to the landing page", async () => {
  const user = userEvent.setup();
  openDemo();
  const notice = await screen.findByRole("region", { name: "Demo" });
  await user.click(within(notice).getByRole("button", { name: /Create my account/ }));
  expect(assign).toHaveBeenLastCalledWith("/?signup=1");
  await user.click(within(notice).getByRole("button", { name: "Leave demo" }));
  expect(assign).toHaveBeenLastCalledWith("/");
  expect(auth.signOut).not.toHaveBeenCalled();
});

test("signing out in the demo means leaving it, never touching a real login", async () => {
  const user = userEvent.setup();
  openDemo();
  await screen.findByRole("heading", { level: 1, name: "Rahul" });
  await user.click(screen.getAllByRole("button", { name: "Leave demo" }).at(-1)!);
  await waitFor(() => expect(assign).toHaveBeenCalledWith("/"));
  expect(auth.signOut).not.toHaveBeenCalled();
});
