/**
 * @vitest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AddToListButton from "./AddToListButton";
import SavePlaceButtons from "./SavePlaceButtons";
import SavedListsPanel from "./SavedListsPanel";
import SavedListsProvider from "./SavedListsProvider";
import SavedPlacesProvider from "./SavedPlacesProvider";
import type { ListEntry, SavedList } from "@/domain/saved-places/saved-lists";
import type {
  SavedPlace,
  SavedPlaceSummary,
} from "@/domain/saved-places/saved-places";

const lists = vi.hoisted(() => ({
  fetchLists: vi.fn(),
  createList: vi.fn(),
  renameList: vi.fn(),
  deleteList: vi.fn(),
  fetchListEntries: vi.fn(),
  addListEntry: vi.fn(),
  removeListEntry: vi.fn(),
}));
const saved = vi.hoisted(() => ({
  fetchSavedPlaces: vi.fn(),
  savePlace: vi.fn(),
  removeSavedPlace: vi.fn(),
}));
vi.mock("@/lib/saved-lists", () => lists);
vi.mock("@/lib/saved-places", () => saved);

const LELLO: SavedPlaceSummary = {
  id: "lello",
  name: "Livraria Lello",
  category: "SHOP",
};
const list = (id: string, name: string): SavedList => ({
  id,
  name,
  createdAt: "2026-12-16T10:00:00.000Z",
});
const CAFES = list("l1", "Cafés");
const BOOKS = list("l2", "Bookshops");
const entry = (listId: string, place = LELLO): ListEntry => ({
  id: `${listId}-${place.id}`,
  listId,
  placeId: place.id,
  addedAt: "2026-12-16T10:00:00.000Z",
  place,
});
const bookmark = (place = LELLO): SavedPlace => ({
  type: "BOOKMARK",
  savedAt: "2026-12-16T10:00:00.000Z",
  place,
});

let inLists: Record<string, ListEntry[]>;

function setUp({
  userLists = [CAFES, BOOKS],
  bookmarks = [bookmark()],
}: { userLists?: SavedList[]; bookmarks?: SavedPlace[] } = {}) {
  inLists = Object.fromEntries(userLists.map((item) => [item.id, []]));
  lists.fetchLists.mockResolvedValue({ ok: true, lists: userLists });
  lists.fetchListEntries.mockImplementation(async (listId: string) => ({
    ok: true,
    entries: inLists[listId] ?? [],
  }));
  lists.addListEntry.mockImplementation(
    async (listId: string, placeId: string) => {
      const added = entry(listId, { ...LELLO, id: placeId });
      inLists[listId] = [added, ...(inLists[listId] ?? [])];
      return { ok: true, entry: added };
    }
  );
  lists.removeListEntry.mockImplementation(
    async (listId: string, placeId: string) => {
      inLists[listId] = inLists[listId].filter((e) => e.placeId !== placeId);
      return { ok: true };
    }
  );
  saved.fetchSavedPlaces.mockResolvedValue({ ok: true, saved: bookmarks });
  saved.savePlace.mockResolvedValue({ ok: true });
  saved.removeSavedPlace.mockResolvedValue({ ok: true });
}

function show({
  loggedIn = true,
  withPanel = false,
}: { loggedIn?: boolean; withPanel?: boolean } = {}) {
  return render(
    <SavedPlacesProvider loggedIn={loggedIn}>
      <SavedListsProvider>
        <SavePlaceButtons place={LELLO} variant="full" />
        <AddToListButton place={LELLO} variant="full" />
        {withPanel && <SavedListsPanel />}
      </SavedListsProvider>
    </SavedPlacesProvider>
  );
}

async function openMenu() {
  await userEvent.click(screen.getByRole("button", { name: "Add to list" }));
  return screen.findByRole("dialog", { name: "Add Livraria Lello to a list" });
}

const box = (name: string) =>
  screen.getByRole("checkbox", { name }) as HTMLInputElement;

beforeEach(() => {
  [...Object.values(lists), ...Object.values(saved)].forEach((fn) =>
    fn.mockReset()
  );
});
afterEach(() => cleanup());

describe("AddToListButton", () => {
  it("shows nothing to a user who is not logged in", () => {
    setUp();
    show({ loggedIn: false });
    expect(screen.queryByRole("button", { name: /list/i })).toBeNull();
    expect(lists.fetchLists).not.toHaveBeenCalled();
  });

  it("loads the lists only when the menu is opened, with a box ticked for each list that has the place", async () => {
    setUp();
    inLists.l2 = [entry("l2")];
    show();
    expect(lists.fetchLists).not.toHaveBeenCalled();

    await openMenu();
    await waitFor(() => expect(box("Bookshops").checked).toBe(true));
    expect(box("Cafés").checked).toBe(false);
    expect(lists.fetchListEntries).toHaveBeenCalledWith("l1");
    expect(lists.fetchListEntries).toHaveBeenCalledWith("l2");
  });

  it("adds the place to a list when its box is ticked, and the list shows it (AC1)", async () => {
    setUp();
    show({ withPanel: true });

    await openMenu();
    await waitFor(() => expect(box("Cafés").disabled).toBe(false));
    await userEvent.click(box("Cafés"));

    expect(lists.addListEntry).toHaveBeenCalledWith("l1", "lello");
    await waitFor(() => expect(box("Cafés").checked).toBe(true));

    await userEvent.keyboard("{Escape}");
    await userEvent.click(screen.getByRole("button", { name: /^Cafés/ }));
    expect(
      await screen.findByRole("link", { name: "Livraria Lello" })
    ).toBeTruthy();
  });

  it("takes the place out of one list only when its box is unticked (AC2)", async () => {
    setUp();
    inLists.l1 = [entry("l1")];
    inLists.l2 = [entry("l2")];
    show();

    await openMenu();
    await waitFor(() => expect(box("Cafés").checked).toBe(true));
    await userEvent.click(box("Cafés"));

    expect(lists.removeListEntry).toHaveBeenCalledWith("l1", "lello");
    await waitFor(() => expect(box("Cafés").checked).toBe(false));
    expect(box("Bookshops").checked).toBe(true);
    expect(saved.removeSavedPlace).not.toHaveBeenCalled();
    expect(
      screen
        .getByRole("button", { name: /bookmark/i })
        .getAttribute("aria-pressed")
    ).toBe("true");
  });

  it("takes the place out of every list when its bookmark is removed (AC3)", async () => {
    setUp();
    inLists.l1 = [entry("l1")];
    inLists.l2 = [entry("l2")];
    show();

    await openMenu();
    await waitFor(() => expect(box("Cafés").checked).toBe(true));
    await userEvent.keyboard("{Escape}");

    await userEvent.click(screen.getByRole("button", { name: /bookmark/i }));
    expect(saved.removeSavedPlace).toHaveBeenCalledWith("lello", "BOOKMARK");

    await openMenu();
    await waitFor(() => expect(box("Cafés").checked).toBe(false));
    expect(box("Bookshops").checked).toBe(false);
  });

  it("keeps the place in the lists when removing the bookmark fails", async () => {
    setUp();
    inLists.l1 = [entry("l1")];
    saved.removeSavedPlace.mockResolvedValue({ ok: false, message: "No" });
    show();

    await openMenu();
    await waitFor(() => expect(box("Cafés").checked).toBe(true));
    await userEvent.keyboard("{Escape}");
    await userEvent.click(screen.getByRole("button", { name: /bookmark/i }));
    await screen.findByText("No");

    await openMenu();
    expect(box("Cafés").checked).toBe(true);
  });

  it("bookmarks a place that is not bookmarked before adding it (AC4)", async () => {
    setUp({ bookmarks: [] });
    show();

    const menu = await openMenu();
    expect(menu.textContent).toMatch(/Adding it to a list bookmarks it too/);
    await waitFor(() => expect(box("Cafés").disabled).toBe(false));
    await userEvent.click(box("Cafés"));

    await waitFor(() => expect(box("Cafés").checked).toBe(true));
    expect(saved.savePlace).toHaveBeenCalledWith("lello", "BOOKMARK");
    expect(saved.savePlace.mock.invocationCallOrder[0]).toBeLessThan(
      lists.addListEntry.mock.invocationCallOrder[0]
    );
    expect(menu.textContent).not.toMatch(/bookmarks it too/);
  });

  it("does not add the place when bookmarking it fails, and says why", async () => {
    setUp({ bookmarks: [] });
    saved.savePlace.mockResolvedValue({ ok: false, message: "No" });
    show();

    await openMenu();
    await waitFor(() => expect(box("Cafés").disabled).toBe(false));
    await userEvent.click(box("Cafés"));

    expect(
      await screen.findByText(
        "Could not bookmark the place, so it was not added."
      )
    ).toBeTruthy();
    expect(lists.addListEntry).not.toHaveBeenCalled();
    expect(box("Cafés").checked).toBe(false);
  });

  it("shows the error of the API and leaves the box unticked", async () => {
    setUp();
    lists.addListEntry.mockResolvedValue({
      ok: false,
      message: "Could not add the place to the list. Please try again.",
    });
    show();

    await openMenu();
    await waitFor(() => expect(box("Cafés").disabled).toBe(false));
    await userEvent.click(box("Cafés"));

    expect(
      await screen.findByText(
        "Could not add the place to the list. Please try again."
      )
    ).toBeTruthy();
    expect(box("Cafés").checked).toBe(false);
  });

  it("reads the list again when the place was already in it (added from another tab)", async () => {
    setUp();
    lists.addListEntry.mockImplementation(async (listId: string) => {
      inLists[listId] = [entry(listId)];
      return {
        ok: false,
        reason: "ALREADY_IN_LIST",
        message: "The place is already in this list.",
      };
    });
    show();

    await openMenu();
    await waitFor(() => expect(box("Cafés").disabled).toBe(false));
    await userEvent.click(box("Cafés"));

    await waitFor(() => expect(box("Cafés").checked).toBe(true));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("links to Saved when the user has no lists", async () => {
    setUp({ userLists: [] });
    show();

    await openMenu();
    expect(
      (
        await screen.findByRole("link", { name: "Make one on Saved" })
      ).getAttribute("href")
    ).toBe("/my-places");
  });

  it("shows the error when the lists cannot be loaded, and tries again", async () => {
    setUp();
    lists.fetchLists.mockResolvedValueOnce({
      ok: false,
      message: "Could not load your lists. Please try again.",
    });
    show();

    await openMenu();
    await screen.findByText("Could not load your lists. Please try again.");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("checkbox", { name: "Cafés" })).toBeTruthy();
  });

  it("names the compact button after the place", async () => {
    setUp();
    render(
      <SavedPlacesProvider loggedIn>
        <SavedListsProvider>
          <AddToListButton place={LELLO} />
        </SavedListsProvider>
      </SavedPlacesProvider>
    );

    await act(async () => {});
    expect(
      screen.getByRole("button", { name: "Add to list: Livraria Lello" })
    ).toBeTruthy();
  });
});

describe("SavePlaceButtons: choosing a list when bookmarking", () => {
  it("opens the lists as soon as the place is bookmarked, and adds it to the one ticked", async () => {
    setUp({ bookmarks: [] });
    show();

    await waitFor(() =>
      expect(
        screen
          .getByRole("button", { name: "Bookmark" })
          .hasAttribute("disabled")
      ).toBe(false)
    );
    await userEvent.click(screen.getByRole("button", { name: "Bookmark" }));

    const picker = await screen.findByRole("dialog", {
      name: "Add Livraria Lello to a list",
    });
    expect(picker.textContent).toMatch(/Bookmarked\. Add it to a list\?/);
    expect(saved.savePlace).toHaveBeenCalledWith("lello", "BOOKMARK");

    await waitFor(() => expect(box("Bookshops").disabled).toBe(false));
    await userEvent.click(box("Bookshops"));

    await waitFor(() => expect(box("Bookshops").checked).toBe(true));
    expect(lists.addListEntry).toHaveBeenCalledWith("l2", "lello");
    expect(saved.savePlace).toHaveBeenCalledTimes(1);
  });

  it("closes the lists when bookmarking fails", async () => {
    setUp({ bookmarks: [] });
    saved.savePlace.mockResolvedValue({ ok: false, message: "No" });
    show();

    await waitFor(() =>
      expect(
        screen
          .getByRole("button", { name: "Bookmark" })
          .hasAttribute("disabled")
      ).toBe(false)
    );
    await userEvent.click(screen.getByRole("button", { name: "Bookmark" }));

    await screen.findByText("No");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("does not open the lists when the bookmark is removed", async () => {
    setUp();
    show();

    await userEvent.click(
      await screen.findByRole("button", { name: "Bookmarked" })
    );

    expect(saved.removeSavedPlace).toHaveBeenCalledWith("lello", "BOOKMARK");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(lists.fetchLists).not.toHaveBeenCalled();
  });

  it("does not open the lists where the page has none, as on the trip planner", async () => {
    setUp({ bookmarks: [] });
    render(
      <SavedPlacesProvider loggedIn>
        <SavePlaceButtons place={LELLO} variant="full" />
      </SavedPlacesProvider>
    );

    await waitFor(() =>
      expect(
        screen
          .getByRole("button", { name: "Bookmark" })
          .hasAttribute("disabled")
      ).toBe(false)
    );
    await userEvent.click(screen.getByRole("button", { name: "Bookmark" }));

    expect(saved.savePlace).toHaveBeenCalledWith("lello", "BOOKMARK");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
