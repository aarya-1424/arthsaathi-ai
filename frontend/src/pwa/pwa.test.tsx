import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, expect, test, vi } from "vitest";
import { AppBanners } from "./AppBanners";
import { InstallCard } from "./InstallCard";
import { announceUpdate, listenForInstall, resetForTests } from "./pwa";

beforeAll(() => listenForInstall());

afterEach(() => {
  act(() => resetForTests());
  setOnline(true);
});

function setOnline(online: boolean) {
  Object.defineProperty(navigator, "onLine", { configurable: true, get: () => online });
  window.dispatchEvent(new Event(online ? "online" : "offline"));
}

/** Pretend Chrome offers to install the app. */
function offerInstall(outcome: "accepted" | "dismissed") {
  const prompt = vi.fn(async () => undefined);
  const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt, userChoice: Promise.resolve({ outcome }) });
  act(() => void window.dispatchEvent(event));
  return { prompt, event };
}

test("nothing shows while online with no new version", () => {
  const { container } = render(<AppBanners />);
  expect(container).toBeEmptyDOMElement();
});

test("going offline shows a plain message, and it goes away when back online", () => {
  render(<AppBanners />);
  act(() => setOnline(false));
  expect(screen.getByRole("status")).toHaveTextContent("You're offline.");
  act(() => setOnline(true));
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

test("a new version waits until the person taps Refresh, or can be left for later", async () => {
  const user = userEvent.setup();
  const apply = vi.fn();
  render(<AppBanners />);
  act(() => announceUpdate(apply));
  expect(screen.getByText("A new version of ArthSaathi is ready.")).toBeInTheDocument();
  expect(apply).not.toHaveBeenCalled(); // never reloads by itself
  await user.click(screen.getByRole("button", { name: "Refresh" }));
  expect(apply).toHaveBeenCalledOnce();

  act(() => announceUpdate(apply));
  await user.click(screen.getByRole("button", { name: "Later" }));
  expect(screen.queryByText("A new version of ArthSaathi is ready.")).not.toBeInTheDocument();
});

test("without Chrome's install offer, Settings explains how to add it on Android and iPhone", () => {
  render(<InstallCard />);
  expect(screen.queryByRole("button", { name: "Install ArthSaathi" })).not.toBeInTheDocument();
  expect(screen.getByText(/Android: open this site in Chrome/)).toBeInTheDocument();
  expect(screen.getByText(/iPhone: open this site in Safari/)).toBeInTheDocument();
});

test("when Chrome offers it, one tap opens the install box, and once accepted it says installed", async () => {
  const user = userEvent.setup();
  render(<InstallCard />);
  const { prompt, event } = offerInstall("accepted");
  expect(event.defaultPrevented).toBe(true); // Chrome's own small bar is replaced by our button
  await user.click(screen.getByRole("button", { name: "Install ArthSaathi" }));
  expect(prompt).toHaveBeenCalledOnce();
  expect(await screen.findByText("ArthSaathi is installed on this device.")).toBeInTheDocument();
});

test("if the person says no, the button goes and the instructions come back", async () => {
  const user = userEvent.setup();
  render(<InstallCard />);
  offerInstall("dismissed");
  await user.click(screen.getByRole("button", { name: "Install ArthSaathi" }));
  expect(await screen.findByText(/Android: open this site in Chrome/)).toBeInTheDocument();
  expect(screen.queryByText("ArthSaathi is installed on this device.")).not.toBeInTheDocument();
});
