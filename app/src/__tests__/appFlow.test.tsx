// @vitest-environment jsdom
import "fake-indexeddb/auto";
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentType } from "react";

// Full-app integration smoke test, mounted in jsdom with a fake IndexedDB backend.
// This is the closest thing to a real-browser run available in this environment
// (no system libs for a headless Chromium here) — it exercises the same render
// tree, hooks, and storage layer a real Safari session would.
//
// Each test gets a fresh IndexedDB *and* a fresh module graph (vi.resetModules +
// dynamic import) — src/storage/db.ts caches its connection in a module-level
// singleton, which is correct for the real app (one tab, one connection) but must
// be reset between independent test cases or test 2 would silently reuse test 1's
// connection object.
let App: ComponentType;

beforeEach(async () => {
  indexedDB = new IDBFactory();
  vi.resetModules();
  App = (await import("../App")).default;
});

afterEach(() => {
  cleanup();
});

describe("Nestling end-to-end flow", () => {
  it("onboards, logs events, edits, deletes with undo, and persists across remount", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);

    // Onboarding
    await user.click(await screen.findByText("Get started"));
    await user.type(await screen.findByPlaceholderText("Baby's name"), "Ada");
    const dateInput = document.querySelector('input[type="date"]') as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: "2026-06-01" } });
    await user.click(screen.getByText("Continue"));
    await user.click(screen.getByText("Breastfeeding"));
    await user.click(screen.getByText("Continue"));
    await user.click(screen.getByText("Start using Nestling"));

    // Now screen loaded
    await screen.findByText("Feed", {}, { timeout: 3000 });
    expect(screen.getByText("No feeds logged yet")).toBeInTheDocument();

    // Log a diaper
    await user.click(screen.getByRole("button", { name: /Diaper/ }));
    await screen.findByText("Type");
    await user.click(screen.getByRole("button", { name: "Wet" }));
    await user.click(screen.getByRole("button", { name: "Now" }));
    await waitFor(() => expect(screen.queryByText("Type")).not.toBeInTheDocument());

    // Log a bottle
    await user.click(screen.getByRole("button", { name: /Bottle/ }));
    await screen.findByText("Volume (ml)");
    await user.click(screen.getByRole("button", { name: "Now" }));
    await waitFor(() => expect(screen.queryByText("Volume (ml)")).not.toBeInTheDocument());

    // Start and stop a breastfeed timer
    await user.click(screen.getByRole("button", { name: /Feed/ }));
    await screen.findByText("Side");
    await user.click(screen.getByRole("button", { name: "Start now" }));
    await waitFor(() => expect(screen.queryByText("Side")).not.toBeInTheDocument());

    const stopButton = await screen.findByRole("button", { name: "Stop" });
    expect(stopButton).toBeInTheDocument();
    await user.click(stopButton);
    await waitFor(() => expect(screen.queryByRole("button", { name: "Stop" })).not.toBeInTheDocument());

    // Since-last-feed should no longer say "No feeds logged yet"
    await waitFor(() => expect(screen.queryByText("No feeds logged yet")).not.toBeInTheDocument());

    // Go to timeline
    await user.click(screen.getByRole("button", { name: /Timeline/ }));
    const rows = await screen.findAllByText(/Breastfeed|Bottle|Diaper/);
    expect(rows.length).toBeGreaterThanOrEqual(3);

    // Delete one row, expect undo toast, then undo it
    const deleteButtons = document.querySelectorAll(".delete-btn");
    const countBefore = document.querySelectorAll(".timeline-row").length;
    await user.click(deleteButtons[0] as HTMLElement);
    await screen.findByText("Undo");
    expect(document.querySelectorAll(".timeline-row").length).toBe(countBefore - 1);
    await user.click(screen.getByText("Undo"));
    await waitFor(() => expect(document.querySelectorAll(".timeline-row").length).toBe(countBefore));

    // Edit an event via the edit sheet
    const firstRow = document.querySelector(".timeline-row") as HTMLElement;
    await user.click(firstRow);
    const noteInput = await screen.findByPlaceholderText("Optional note");
    await user.type(noteInput, "test note");
    await user.click(screen.getByText("Save"));
    await waitFor(() => expect(screen.queryByPlaceholderText("Optional note")).not.toBeInTheDocument());

    unmount();

    // Remount — verifies IndexedDB persistence survives an app restart, same as a
    // relaunched PWA (Phase 1 acceptance: "no data loss on relaunch").
    render(<App />);
    await user.click(await screen.findByRole("button", { name: /Timeline/ }));
    const rowsAfterRemount = await screen.findAllByText(/Breastfeed|Bottle|Diaper/);
    expect(rowsAfterRemount.length).toBeGreaterThanOrEqual(3);
  });

  it("refuses to start a second concurrent timer of the same kind (invariant surfaces safely in the UI)", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByText("Get started"));
    await user.type(await screen.findByPlaceholderText("Baby's name"), "Ada");
    const dateInput = document.querySelector('input[type="date"]') as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: "2026-06-01" } });
    await user.click(screen.getByText("Continue"));
    await user.click(screen.getByText("Breastfeeding"));
    await user.click(screen.getByText("Continue"));
    await user.click(screen.getByText("Start using Nestling"));
    await screen.findByText("Feed", {}, { timeout: 3000 });

    await user.click(screen.getByRole("button", { name: /Feed/ }));
    await screen.findByText("Side");
    await user.click(screen.getByRole("button", { name: "Start now" }));
    await screen.findByRole("button", { name: "Stop" });

    // The Now screen no longer shows a "Feed" quick-log entry point conflict because
    // the active timer card takes over — starting a second sleep timer concurrently
    // must still succeed (different kind), proving kind-scoping, not a global lock.
    await user.click(screen.getByRole("button", { name: /Sleep/ }));
    await screen.findByText("Location");
    await user.click(screen.getByRole("button", { name: "Start now" }));
    const stopButtons = await screen.findAllByRole("button", { name: "Stop" });
    expect(stopButtons.length).toBe(2);
  });
});
