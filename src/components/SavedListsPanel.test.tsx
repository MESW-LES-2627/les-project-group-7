/**
 * @vitest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SavedListsPanel from "./SavedListsPanel";
import type { SavedList } from "@/domain/saved-places/saved-lists";

const api = vi.hoisted(() => ({
  fetchLists: vi.fn(),
  createList: vi.fn(),
  renameList: vi.fn(),
  deleteList: vi.fn(),
}));
vi.mock("@/lib/saved-lists", () => api);

const list = (id: string, name: string): SavedList => ({
  id,
  name,
  createdAt: "2026-12-16T10:00:00.000Z",
});
const CAFES = list("l1", "Best cafés in Paris");
const BARS = list("l2", "Bars");

async function show(lists: SavedList[] = [CAFES, BARS]) {
  api.fetchLists.mockResolvedValue({ ok: true, lists });
  render(<SavedListsPanel />);
  await screen.findByRole("heading", { name: `Lists (${lists.length})` });
}

const listNames = () =>
  within(screen.getByRole("list", { name: "Your lists" }))
    .getAllByRole("listitem")
    .map((item) => item.firstElementChild?.textContent);

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
});
afterEach(() => cleanup());

describe("SavedListsPanel: loading", () => {
  it("shows the lists of the user", async () => {
    await show();
    expect(listNames()).toEqual(["Best cafés in Paris", "Bars"]);
  });

  it("says when there are no lists yet", async () => {
    await show([]);
    expect(screen.getByText(/No lists yet/)).toBeTruthy();
  });

  it("shows the error and loads again with Try again", async () => {
    api.fetchLists.mockResolvedValueOnce({
      ok: false,
      message: "Could not load your lists. Please try again.",
    });
    render(<SavedListsPanel />);

    expect(screen.getByRole("status").textContent).toMatch(/Loading/);
    await screen.findByText("Could not load your lists. Please try again.");

    api.fetchLists.mockResolvedValueOnce({ ok: true, lists: [CAFES] });
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("heading", { name: "Lists (1)" });
  });
});

describe("SavedListsPanel: create (AC1, AC4)", () => {
  it("creates a list with a name and shows it", async () => {
    await show([]);
    api.createList.mockResolvedValue({ ok: true, list: CAFES });

    await userEvent.click(screen.getByRole("button", { name: "New list" }));
    await userEvent.type(
      screen.getByLabelText("Name of the new list"),
      "  Best cafés in Paris "
    );
    await userEvent.click(screen.getByRole("button", { name: "Create list" }));

    expect(api.createList).toHaveBeenCalledWith("Best cafés in Paris");
    await screen.findByRole("heading", { name: "Lists (1)" });
    expect(listNames()).toEqual(["Best cafés in Paris"]);
    expect(screen.queryByLabelText("Name of the new list")).toBeNull();
  });

  it("shows an error for an empty name, with no request", async () => {
    await show([]);

    await userEvent.click(screen.getByRole("button", { name: "New list" }));
    const input = screen.getByLabelText("Name of the new list");
    await userEvent.type(input, "   {Enter}");

    expect(screen.getByRole("alert").textContent).toBe("Give the list a name");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(api.createList).not.toHaveBeenCalled();

    // The error goes away when the name is changed.
    await userEvent.type(input, "x");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows an error for a name over 60 characters", async () => {
    await show([]);

    await userEvent.click(screen.getByRole("button", { name: "New list" }));
    await userEvent.type(
      screen.getByLabelText("Name of the new list"),
      `${"a".repeat(61)}{Enter}`
    );

    expect(screen.getByRole("alert").textContent).toBe(
      "The name can have 60 characters at most"
    );
    expect(api.createList).not.toHaveBeenCalled();
  });

  it("shows the answer of the API when the name is already used, and keeps the form", async () => {
    await show([CAFES]);
    api.createList.mockResolvedValue({
      ok: false,
      message: "You already have a list with this name",
    });

    await userEvent.click(screen.getByRole("button", { name: "New list" }));
    await userEvent.type(
      screen.getByLabelText("Name of the new list"),
      "Best cafés in Paris{Enter}"
    );

    expect((await screen.findByRole("alert")).textContent).toBe(
      "You already have a list with this name"
    );
    expect(listNames()).toEqual(["Best cafés in Paris"]);
  });

  it("cancels with Cancel and with Escape", async () => {
    await show([]);

    await userEvent.click(screen.getByRole("button", { name: "New list" }));
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByLabelText("Name of the new list")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "New list" }));
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByLabelText("Name of the new list")).toBeNull();
    expect(api.createList).not.toHaveBeenCalled();
  });
});

describe("SavedListsPanel: rename (AC2, AC4)", () => {
  it("shows the new name", async () => {
    await show();
    api.renameList.mockResolvedValue({
      ok: true,
      list: { ...BARS, name: "Wine bars" },
    });

    await userEvent.click(
      screen.getByRole("button", { name: "Rename list: Bars" })
    );
    const input = screen.getByLabelText("New name for Bars");
    expect((input as HTMLInputElement).value).toBe("Bars");

    await userEvent.clear(input);
    await userEvent.type(input, "Wine bars{Enter}");

    expect(api.renameList).toHaveBeenCalledWith("l2", "Wine bars");
    await waitFor(() =>
      expect(listNames()).toEqual(["Best cafés in Paris", "Wine bars"])
    );
  });

  it("shows an error for an empty name, with no request", async () => {
    await show();

    await userEvent.click(
      screen.getByRole("button", { name: "Rename list: Bars" })
    );
    await userEvent.clear(screen.getByLabelText("New name for Bars"));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByRole("alert").textContent).toBe("Give the list a name");
    expect(api.renameList).not.toHaveBeenCalled();
  });

  it("keeps the old name on Cancel", async () => {
    await show();

    await userEvent.click(
      screen.getByRole("button", { name: "Rename list: Bars" })
    );
    await userEvent.type(screen.getByLabelText("New name for Bars"), " x");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(listNames()).toEqual(["Best cafés in Paris", "Bars"]);
  });
});

describe("SavedListsPanel: delete (AC3)", () => {
  it("asks first, says the places stay in the bookmarks, then removes the list", async () => {
    await show();
    api.deleteList.mockResolvedValue({ ok: true });

    await userEvent.click(
      screen.getByRole("button", { name: "Delete list: Bars" })
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).toMatch(
      /The places in it stay in your bookmarks/
    );

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Delete list" })
    );

    expect(api.deleteList).toHaveBeenCalledWith("l2");
    await screen.findByRole("heading", { name: "Lists (1)" });
    expect(listNames()).toEqual(["Best cafés in Paris"]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps the list on Cancel", async () => {
    await show();

    await userEvent.click(
      screen.getByRole("button", { name: "Delete list: Bars" })
    );
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Cancel",
      })
    );

    expect(api.deleteList).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(listNames()).toEqual(["Best cafés in Paris", "Bars"]);
  });

  it("shows the error and keeps the list when it fails", async () => {
    await show();
    api.deleteList.mockResolvedValue({
      ok: false,
      message: "Could not delete the list. Please try again.",
    });

    await userEvent.click(
      screen.getByRole("button", { name: "Delete list: Bars" })
    );
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Delete list",
      })
    );

    expect(
      (await within(screen.getByRole("dialog")).findByRole("alert")).textContent
    ).toBe("Could not delete the list. Please try again.");
    expect(listNames()).toEqual(["Best cafés in Paris", "Bars"]);
  });
});
