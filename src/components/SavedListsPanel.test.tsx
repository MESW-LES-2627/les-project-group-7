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
import SavedListsProvider from "./SavedListsProvider";
import type { ListEntry, SavedList } from "@/domain/saved-places/saved-lists";

const api = vi.hoisted(() => ({
  fetchLists: vi.fn(),
  createList: vi.fn(),
  renameList: vi.fn(),
  deleteList: vi.fn(),
  fetchListEntries: vi.fn(),
  addListEntry: vi.fn(),
  removeListEntry: vi.fn(),
}));
vi.mock("@/lib/saved-lists", () => api);

const list = (id: string, name: string): SavedList => ({
  id,
  name,
  createdAt: "2026-12-16T10:00:00.000Z",
});
const CAFES = list("l1", "Best cafés in Paris");
const BARS = list("l2", "Bars");

const entry = (listId: string, placeId: string, name: string): ListEntry => ({
  id: `${listId}-${placeId}`,
  listId,
  placeId,
  addedAt: "2026-12-16T10:00:00.000Z",
  place: { id: placeId, name, category: "CAFE" },
});

const panel = () => (
  <SavedListsProvider>
    <SavedListsPanel />
  </SavedListsProvider>
);

async function show(lists: SavedList[] = [CAFES, BARS]) {
  api.fetchLists.mockResolvedValue({ ok: true, lists });
  render(panel());
  await screen.findByRole("heading", { name: `Lists (${lists.length})` });
}

const listNames = () =>
  Array.from(
    screen
      .getByRole("list", { name: "Your lists" })
      .querySelectorAll("[aria-expanded] > span:first-of-type")
  ).map((name) => name.textContent);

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
    render(panel());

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

describe("SavedListsPanel: the places of a list (#52)", () => {
  it("shows the places of an open list as the bookmarks are shown, with no Add to list", async () => {
    await show();
    api.fetchListEntries.mockResolvedValue({
      ok: true,
      entries: [
        {
          ...entry("l1", "p1", "Café A"),
          place: {
            id: "p1",
            name: "Café A",
            category: "CAFE",
            averageRating: 4.25,
            address: "Rua A 1",
            city: { name: "Porto", country: "Portugal" },
          },
        },
      ],
    });

    await userEvent.click(
      screen.getByRole("button", { name: /^Best cafés in Paris/ })
    );
    const row = (await screen.findByRole("link", { name: "Café A" })).closest(
      "li"
    ) as HTMLElement;

    expect(row.textContent).toMatch(/4\.3/);
    expect(row.textContent).toMatch(/Rua A 1/);
    expect(
      within(row).getByRole("button", {
        name: "Remove from Best cafés in Paris: Café A",
      })
    ).toBeTruthy();
    expect(within(row).queryByRole("button", { name: /list/i })).toBeNull();
  });

  it("opens a list to show its places (AC1) and closes it again", async () => {
    await show();
    api.fetchListEntries.mockResolvedValue({
      ok: true,
      entries: [entry("l1", "p1", "Café A"), entry("l1", "p2", "Café B")],
    });

    const toggle = screen.getByRole("button", { name: /^Best cafés in Paris/ });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    await userEvent.click(toggle);

    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    const places = await screen.findByRole("list", {
      name: "Places in Best cafés in Paris",
    });
    expect(
      within(places)
        .getAllByRole("link")
        .map((link) => [link.textContent, link.getAttribute("href")])
    ).toEqual([
      ["Café A", "/places/p1"],
      ["Café B", "/places/p2"],
    ]);
    expect(toggle.textContent).toMatch(/\(2\)/);
    expect(api.fetchListEntries).toHaveBeenCalledWith("l1");

    await userEvent.click(toggle);
    expect(screen.queryByRole("list", { name: /Places in/ })).toBeNull();

    await userEvent.click(toggle);
    expect(api.fetchListEntries).toHaveBeenCalledTimes(1);
  });

  it("says when a list has no places", async () => {
    await show();
    api.fetchListEntries.mockResolvedValue({ ok: true, entries: [] });

    await userEvent.click(screen.getByRole("button", { name: /^Bars/ }));
    expect(await screen.findByText(/No places yet/)).toBeTruthy();
  });

  it("shows an error and loads the places again with Try again", async () => {
    await show();
    api.fetchListEntries.mockResolvedValueOnce({ ok: false, message: "No" });

    await userEvent.click(screen.getByRole("button", { name: /^Bars/ }));
    await screen.findByText(/could not be loaded/);

    api.fetchListEntries.mockResolvedValueOnce({
      ok: true,
      entries: [entry("l2", "p1", "Bar A")],
    });
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("link", { name: "Bar A" })).toBeTruthy();
  });

  it("removes a place from that list only (AC2)", async () => {
    await show();
    api.fetchListEntries.mockImplementation(async (listId: string) => ({
      ok: true,
      entries: [entry(listId, "p1", "Shared place")],
    }));
    api.removeListEntry.mockResolvedValue({ ok: true });

    await userEvent.click(
      screen.getByRole("button", { name: /^Best cafés in Paris/ })
    );
    await userEvent.click(screen.getByRole("button", { name: /^Bars/ }));
    await screen.findAllByRole("link", { name: "Shared place" });

    await userEvent.click(
      screen.getByRole("button", {
        name: "Remove from Best cafés in Paris: Shared place",
      })
    );

    expect(api.removeListEntry).toHaveBeenCalledWith("l1", "p1");
    await screen.findByText(/No places yet/);
    expect(
      within(screen.getByRole("list", { name: "Places in Bars" })).getByRole(
        "link",
        { name: "Shared place" }
      )
    ).toBeTruthy();
  });

  it("keeps the place and shows the error when removing fails", async () => {
    await show();
    api.fetchListEntries.mockResolvedValue({
      ok: true,
      entries: [entry("l2", "p1", "Bar A")],
    });
    api.removeListEntry.mockResolvedValue({
      ok: false,
      message: "Could not remove the place from the list. Please try again.",
    });

    await userEvent.click(screen.getByRole("button", { name: /^Bars/ }));
    await userEvent.click(
      await screen.findByRole("button", { name: "Remove from Bars: Bar A" })
    );

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Could not remove the place from the list. Please try again."
    );
    expect(screen.getByRole("link", { name: "Bar A" })).toBeTruthy();
  });
});
