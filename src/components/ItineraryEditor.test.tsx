/**
 * @vitest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { PlaceCategory } from "@prisma/client";
import "@/test-support/dom";
import { chooseOption } from "@/test-support/select";
import { chooseTime, leaveTimeField, shownTime } from "@/test-support/time";
import { fakeTimetableLayout, openStop } from "@/test-support/timetable";
import ItineraryEditor from "./ItineraryEditor";
import type {
  EditorDay,
  EditorStop,
} from "@/domain/itinerary/itinerary-editor";
import type { PlaceItem } from "@/types/place";

// Each test renders the whole editor (timetable, panes, dialogs). A few take 2 to 5 s alone and went past the default 5 s when the whole suite ran in parallel.
vi.setConfig({ testTimeout: 20000 });

vi.mock("@/components/MapWrapper", () => ({
  default: ({
    places,
    addAction,
    selectedCenter,
    openPin,
  }: {
    places: { id: string; number?: number }[];
    addAction?: { label: string; onAdd: (id: string) => void };
    selectedCenter?: [number, number] | null;
    openPin?: { placeId: string } | null;
  }) => (
    <div
      data-testid="map"
      data-center={selectedCenter ? selectedCenter.join(",") : ""}
      data-open-pin={openPin?.placeId ?? ""}
      data-numbers={places
        .map((place) => `${place.id}=${place.number ?? ""}`)
        .join(",")}
    >
      {places.length} pins
      {places.map((place) => (
        <button key={place.id} onClick={() => addAction?.onAdd(place.id)}>
          {addAction?.label} ({place.id})
        </button>
      ))}
    </div>
  ),
}));

const savedPlaces = vi.hoisted(() => ({ value: null as unknown }));
vi.mock("@/components/SavedPlacesProvider", () => ({
  useSavedPlaces: () => savedPlaces.value,
}));

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
}));

const days: EditorDay[] = [
  { id: "d1", dayNumber: 1, date: "2026-12-01" },
  { id: "d2", dayNumber: 2, date: "2026-12-02" },
  { id: "d3", dayNumber: 3, date: "2026-12-03" },
];

function stop(
  id: string,
  dayId: string,
  position: number,
  visitTime: string | null = null,
  latitude = 41.1
): EditorStop {
  return {
    id,
    dayId,
    placeId: `p-${id}`,
    position,
    visitTime,
    durationMinutes: null,
    place: {
      id: `p-${id}`,
      name: `Place ${id}`,
      category: "MUSEUM",
      address: "Rua 1",
      latitude,
      longitude: -8.6,
      priceLevel: null,
      openingHours: null,
    },
  };
}

// Day 1: A (no time), B at 09:00, C at 11:00. Day 2: D.
const stops = [
  stop("A", "d1", 1),
  stop("B", "d1", 2, "09:00"),
  stop("C", "d1", 3, "11:00"),
  stop("D", "d2", 1),
];

const walkingStops = [
  stop("A", "d1", 1),
  stop("B", "d1", 2, null, 41.109),
  stop("C", "d1", 3, null, 41.127),
  stop("D", "d2", 1),
];

const cityPlaces: PlaceItem[] = [
  {
    id: "louvre",
    name: "Louvre",
    category: PlaceCategory.MUSEUM,
    address: "Rue de Rivoli",
    latitude: 48.86,
    longitude: 2.33,
    averageRating: 4.5,
    reviewCount: 3,
  },
];

const base = {
  tripId: "t1",
  cityName: "Paris",
  days,
  initialStops: stops,
  cityPlaces,
  budgetLevel: null,
  dayStart: null,
  dayEnd: null,
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn(async () => json({ stops }));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  toast.dismiss(); // sonner keeps its messages outside the React tree
  savedPlaces.value = null;
  localStorage.clear();
  cleanup();
  vi.unstubAllGlobals();
});

const move = (label: string, name: string) =>
  screen.getByRole("button", { name: `${label}: ${name}` });

// Removing is immediate: the trash button (the Undo of Task 6 takes it back).
async function removeStop(name: string) {
  await openStop(name);
  await userEvent.click(screen.getByRole("button", { name: `Remove ${name}` }));
}

const tab = (name: string | RegExp) => screen.getByRole("tab", { name });
// The header of a day in the timetable is what chooses the day
const dayHeader = (name: string | RegExp) =>
  screen.getByRole("button", { name });
const chooseDay = (n: number) =>
  userEvent.click(dayHeader(new RegExp(`^Day ${n}, `)));
const openSearch = () => userEvent.click(tab("Search and map"));

it("shows approximate walking times only between consecutive stops of the selected day", async () => {
  render(
    <ItineraryEditor {...base} initialStops={[...walkingStops].reverse()} />
  );

  await openStop("Place A");
  expect(screen.queryByText(/min walk/)).toBeNull();
  await openStop("Place B");
  expect(screen.getByText("≈ 17 min walk")).toBeTruthy();
  await openStop("Place C");
  expect(screen.getByText("≈ 35 min walk")).toBeTruthy();

  // Place D is the only stop of Day 2, so no walk comes before it
  await openStop("Place D");
  expect(screen.queryByText(/min walk/)).toBeNull();
});

it("says less than a minute, not 0 min, between stops at almost the same spot", async () => {
  render(
    <ItineraryEditor
      {...base}
      initialStops={[stop("A", "d1", 1), stop("B", "d1", 2)]}
    />
  );

  await openStop("Place B");
  expect(screen.getByText("< 1 min walk")).toBeTruthy();
  expect(screen.getByText("Less than 1 min walk")).toBeTruthy();
  expect(screen.queryByText(/≈ 0 min/)).toBeNull();
});

it("recalculates walking times after a reorder saves", async () => {
  const [first, second, third, otherDayStop] = walkingStops;
  fetchMock
    .mockResolvedValueOnce(json({ error: "Could not move this stop." }, 400))
    .mockResolvedValueOnce(
      json({
        stops: [
          { ...second, position: 1 },
          { ...first, position: 2 },
          third,
          otherDayStop,
        ],
      })
    );
  render(<ItineraryEditor {...base} initialStops={walkingStops} />);

  await openStop("Place B");
  const moveUp = move("Move up", "Place B");
  await userEvent.click(moveUp);
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(screen.getByText("≈ 17 min walk")).toBeTruthy();

  // B is the first stop now: no walk before it, and C is 52 minutes from A
  await userEvent.click(moveUp);
  await waitFor(() => expect(screen.queryByText(/min walk/)).toBeNull());
  await openStop("Place C");
  expect(await screen.findByText("≈ 52 min walk")).toBeTruthy();
  expect(screen.queryByText("≈ 35 min walk")).toBeNull();
});

// @covers US-E6-02 AC1 AC2 AC3 AC6
describe("ItineraryEditor: the Limits card and dialog (#145)", () => {
  const limitsCard = () =>
    within(screen.getByRole("region", { name: "Limits" }));
  const openLimits = () =>
    userEvent.click(screen.getByRole("button", { name: "Edit limits" }));
  const dialog = () => within(screen.getByRole("dialog", { name: "Limits" }));
  const setTime = (label: string, value: string) => chooseTime(label, value);
  const priceSummary = () =>
    within(screen.getByRole("region", { name: "Trip price summary" }));

  it("shows the saved limits on the card", () => {
    render(
      <ItineraryEditor
        {...base}
        budgetLevel="€€"
        dayStart="09:00"
        dayEnd="20:00"
      />
    );
    expect(limitsCard().getByText("€€")).toBeTruthy();
    expect(limitsCard().getByText("09:00–20:00")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    cleanup();

    render(<ItineraryEditor {...base} dayEnd="18:00" />);
    expect(limitsCard().getByText("No limit")).toBeTruthy();
    expect(limitsCard().getByText("Until 18:00")).toBeTruthy();
    cleanup();

    render(<ItineraryEditor {...base} />);
    expect(limitsCard().getByText("Any time")).toBeTruthy();
  });

  // Renders the whole editor and goes through two dialogs: about 2 s alone, over the default 5 s when the whole suite runs in parallel.
  it(
    "saves optional limits and clears them from the itinerary",
    { timeout: 20000 },
    async () => {
      const saved = { budgetLevel: "€€", dayStart: "09:00", dayEnd: "20:00" };
      const cleared = { budgetLevel: null, dayStart: null, dayEnd: null };
      fetchMock
        .mockResolvedValueOnce(json(saved))
        .mockResolvedValueOnce(json(cleared));
      render(<ItineraryEditor {...base} />);

      await openLimits();
      await userEvent.click(dialog().getByRole("button", { name: "€€" }));
      expect(
        dialog()
          .getByRole("button", { name: "€€" })
          .getAttribute("aria-pressed")
      ).toBe("true");
      await setTime("Day start", "09:00");
      await setTime("Day end", "20:00");
      await userEvent.click(
        dialog().getByRole("button", { name: "Save limits" })
      );

      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(priceSummary().getByText("€€")).toBeTruthy();
      expect(limitsCard().getByText("09:00–20:00")).toBeTruthy();
      expect(limitsCard().getByRole("status").textContent).toBe(
        "Limits saved."
      );
      const [url, request] = fetchMock.mock.calls[0];
      expect(url).toBe("/api/trips/t1/itinerary");
      expect(request.method).toBe("PUT");
      expect(JSON.parse(request.body)).toEqual(saved);

      await openLimits();
      await userEvent.click(dialog().getByRole("button", { name: "No limit" }));
      await userEvent.click(
        dialog().getByRole("button", { name: "Clear hours" })
      );
      expect(
        dialog().queryByRole("button", { name: "Clear hours" })
      ).toBeNull();
      await userEvent.click(
        dialog().getByRole("button", { name: "Save limits" })
      );

      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(priceSummary().getByText("Not set")).toBeTruthy();
      expect(limitsCard().getByText("Any time")).toBeTruthy();
      expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual(cleared);
    }
  );

  it("can save only after a change, and Cancel drops the changes", async () => {
    render(<ItineraryEditor {...base} budgetLevel="€" dayStart="09:00" />);
    await openLimits();
    const save = dialog().getByRole<HTMLButtonElement>("button", {
      name: "Save limits",
    });
    expect(save.disabled).toBe(true);

    await userEvent.click(dialog().getByRole("button", { name: "€€€" }));
    await setTime("Day start", "10:30");
    expect(save.disabled).toBe(false);

    await userEvent.click(dialog().getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(limitsCard().getByText("From 09:00")).toBeTruthy();

    await openLimits();
    expect(
      dialog().getByRole("button", { name: "€" }).getAttribute("aria-pressed")
    ).toBe("true");
    expect(shownTime("Day start")).toBe("09:00");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses an end that is not after the start, without sending a write", async () => {
    render(
      <ItineraryEditor
        {...base}
        budgetLevel="€"
        dayStart="09:00"
        dayEnd="20:00"
      />
    );
    await openLimits();
    await userEvent.click(dialog().getByRole("button", { name: "€€€" }));
    await setTime("Day start", "20:00");
    await userEvent.click(
      dialog().getByRole("button", { name: "Save limits" })
    );

    expect(dialog().getByRole("alert").textContent).toBe(
      "The end of the day has to be after its start"
    );
    expect(
      dialog()
        .getByRole("combobox", { name: "Day end hour" })
        .getAttribute("aria-invalid")
    ).toBe("true");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(priceSummary().getByText("€", { exact: true })).toBeTruthy();
  });

  it("keeps the dialog and the draft after a failed save, to retry", async () => {
    fetchMock
      .mockResolvedValueOnce(json({ error: "Could not save" }, 503))
      .mockResolvedValueOnce(
        json({ budgetLevel: null, dayStart: "00:00", dayEnd: null })
      );
    render(<ItineraryEditor {...base} />);
    await openLimits();
    await setTime("Day start", "00:00");

    await userEvent.click(
      dialog().getByRole("button", { name: "Save limits" })
    );
    expect((await dialog().findByRole("alert")).textContent).toMatch(
      /Try again/
    );
    expect(shownTime("Day start")).toBe("00:00");

    await userEvent.click(
      dialog().getByRole("button", { name: "Save limits" })
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(limitsCard().getByText("From 00:00")).toBeTruthy();
    expect(fetchMock.mock.calls[1][1].body).toBe(
      fetchMock.mock.calls[0][1].body
    );
  });
});

describe("ItineraryEditor: the days", () => {
  it("has one header for each day, with the number of places, and Day 1 is chosen", () => {
    render(<ItineraryEditor {...base} />);

    // no second row of buttons above the timetable: its headers are the only way to choose a day
    expect(
      screen.queryByRole("tablist", { name: "Days of the trip" })
    ).toBeNull();
    expect(screen.getAllByRole("button", { name: /^Day \d, / })).toHaveLength(
      3
    );
    expect(dayHeader("Day 1, 3 places").getAttribute("aria-pressed")).toBe(
      "true"
    );
    expect(dayHeader("Day 2, 1 place").getAttribute("aria-pressed")).toBe(
      "false"
    );
    expect(dayHeader("Day 3, 0 places")).toBeTruthy();
  });

  it("shows the stops of every day, each in the column of its day", () => {
    render(<ItineraryEditor {...base} />);

    const day = (n: number) =>
      within(screen.getByRole("group", { name: `Day ${n}` }));
    expect(day(1).getByText("Place A")).toBeTruthy();
    expect(day(1).queryByText("Place D")).toBeNull();
    expect(day(2).getByText("Place D")).toBeTruthy();
    expect(day(2).queryByText("Place A")).toBeNull();
  });

  it("chooses a day with a click or the Enter key on its header", async () => {
    render(<ItineraryEditor {...base} />);

    await userEvent.click(dayHeader(/^Day 2, /));
    expect(dayHeader(/^Day 2, /).getAttribute("aria-pressed")).toBe("true");
    expect(dayHeader(/^Day 1, /).getAttribute("aria-pressed")).toBe("false");

    dayHeader(/^Day 3, /).focus();
    await userEvent.keyboard("{Enter}");
    expect(dayHeader(/^Day 3, /).getAttribute("aria-pressed")).toBe("true");
  });

  it("says what to do in a day with nothing planned, with the date of the day", async () => {
    render(<ItineraryEditor {...base} />);

    await chooseDay(3);

    expect(
      screen.getByText("Nothing planned for Thu 3 Dec 2026 yet.")
    ).toBeTruthy();
  });

  it("opens the search for the chosen day, with the focus in its box, from Add a place", async () => {
    render(<ItineraryEditor {...base} />);
    await chooseDay(2);

    await userEvent.click(
      screen.getByRole("button", { name: "Add a place to Day 2" })
    );

    expect(tab("Search and map").getAttribute("aria-selected")).toBe("true");
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText("Place"))
    );
    expect(screen.getByText(/Adding to/).textContent).toMatch(/Day 2/);
  });
});

describe("ItineraryEditor: the move buttons keep the focus and say why they do not work", () => {
  it("are aria-disabled, never disabled, when the move is not possible", async () => {
    render(<ItineraryEditor {...base} />);
    await openStop("Place A");

    const up = move("Move up", "Place A"); // A is the first stop of its day

    expect(up.getAttribute("aria-disabled")).toBe("true");
    expect((up as HTMLButtonElement).disabled).toBe(false);
  });

  it("can be focused when the move is not possible, and a click does nothing", async () => {
    render(<ItineraryEditor {...base} />);
    await openStop("Place A");
    const up = move("Move up", "Place A");

    up.focus();
    await userEvent.click(up);

    expect(document.activeElement).toBe(up);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("describe the reason of a refused move by the order of the times", async () => {
    render(<ItineraryEditor {...base} />);
    await openStop("Place C");

    // C (11:00) cannot go above B (09:00): the stops with a time keep the order of their times
    const up = move("Move up", "Place C");
    const reasonId = up.getAttribute("aria-describedby");

    expect(up.getAttribute("aria-disabled")).toBe("true");
    expect(reasonId).toBeTruthy();
    expect(document.getElementById(reasonId as string)?.textContent).toMatch(
      /keep the order of their times/
    );
  });

  it("have no reason when the move is possible or only at the end of the day", async () => {
    render(<ItineraryEditor {...base} />);

    await openStop("Place B");
    expect(move("Move up", "Place B").getAttribute("aria-disabled")).toBe(
      "false"
    );
    await openStop("Place A");
    expect(
      move("Move up", "Place A").getAttribute("aria-describedby")
    ).toBeNull();
  });

  it("keep the focus on the button that was pressed while the change is saved and after it", async () => {
    fetchMock.mockImplementation(async () =>
      json({
        stops: [
          stop("B", "d1", 1, "09:00"),
          stop("A", "d1", 2),
          stop("C", "d1", 3, "11:00"),
          stop("D", "d2", 1),
        ],
      })
    );
    render(<ItineraryEditor {...base} />);
    await openStop("Place B");
    const up = move("Move up", "Place B");

    up.focus();
    await userEvent.click(up);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/trips/t1/stops/B");
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({
      position: 1,
    });

    await waitFor(() =>
      expect(screen.getByText(/All stops saved|was/i)).toBeTruthy()
    );
    expect(document.activeElement).toBe(up);
  });
});

describe("ItineraryEditor: the day to add to", () => {
  async function addLouvre() {
    if (!screen.queryByLabelText("Place")) await openSearch();
    await userEvent.type(screen.getByLabelText("Place"), "Lou");
    await userEvent.click(await screen.findByText("Louvre"));
  }

  it("is the day that was chosen", async () => {
    fetchMock.mockImplementation(async () => json({ stops }));
    render(<ItineraryEditor {...base} />);

    await chooseDay(3);
    await addLouvre();

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(
      JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string)
        .dayId
    ).toBe("d3");
  });

  it("falls back to the first day when the chosen day is gone (the trip was made shorter)", async () => {
    const view = render(<ItineraryEditor {...base} />);
    await chooseDay(3);

    // The Edit trip dialog shortens the trip and the page reads its data again
    view.rerender(
      <ItineraryEditor
        {...base}
        days={days.slice(0, 2)}
        initialStops={stops.filter((item) => item.dayId !== "d3")}
      />
    );

    expect(dayHeader(/^Day 1, /).getAttribute("aria-pressed")).toBe("true");

    await addLouvre();
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    // never the removed day: the API would answer "This day is not part of the trip"
    expect(
      JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string)
        .dayId
    ).toBe("d1");
  });

  it("goes back to the chosen day if it is still there after the page is read again", async () => {
    const view = render(<ItineraryEditor {...base} />);
    await chooseDay(2);

    view.rerender(<ItineraryEditor {...base} initialStops={[...stops]} />);

    expect(dayHeader(/^Day 2, /).getAttribute("aria-pressed")).toBe("true");
  });

  it("puts the focus back in the search box after a place was added", async () => {
    render(<ItineraryEditor {...base} />);

    await addLouvre();

    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText("Place"))
    );
  });
});

describe("ItineraryEditor: the page is read again", () => {
  it("shows the stops it is given again, and drops the ones that are gone", async () => {
    const view = render(<ItineraryEditor {...base} />);
    await chooseDay(2);
    expect(screen.getByText("Place D")).toBeTruthy();

    view.rerender(
      <ItineraryEditor
        {...base}
        initialStops={stops.filter((item) => item.id !== "D")}
      />
    );

    expect(screen.queryByText("Place D")).toBeNull();
    await chooseDay(1);
    expect(screen.getByText("Place A")).toBeTruthy();
  });

  it("forgets the unsaved time of a stop that is gone", async () => {
    const view = render(<ItineraryEditor {...base} />);
    await chooseDay(2);
    await openStop("Place D");

    await chooseOption("Visit time of Place D hour", "10");
    expect(screen.getByText(/1 visit time is not saved yet/)).toBeTruthy();

    view.rerender(
      <ItineraryEditor
        {...base}
        initialStops={stops.filter((item) => item.id !== "D")}
      />
    );

    expect(screen.queryByText(/not saved yet/)).toBeNull();
  });

  it("does not save a time while the focus is still in its field, between the hour and the minute", async () => {
    render(<ItineraryEditor {...base} />);
    await chooseDay(2);
    await openStop("Place D");

    await chooseOption("Visit time of Place D hour", "10");
    await userEvent.click(
      screen.getByRole("combobox", { name: "Visit time of Place D minute" })
    );

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("saves a time when the focus goes into the list of another select, and not when it goes into its own", async () => {
    fetchMock.mockImplementation(async () => json({ stops }));
    render(<ItineraryEditor {...base} />);
    await chooseDay(2);
    await openStop("Place D");
    await chooseOption("Visit time of Place D hour", "10");
    const hour = screen.getByRole("combobox", {
      name: "Visit time of Place D hour",
    });

    // The list of its own select: open it, the trigger then names it with aria-controls
    await userEvent.click(hour);
    const own = await screen.findByRole("listbox");
    fireEvent.blur(hour, { relatedTarget: own });
    expect(fetchMock).not.toHaveBeenCalled();
    await userEvent.keyboard("{Escape}");

    // The list of another select
    const other = document.createElement("div");
    other.setAttribute("role", "listbox");
    other.id = "another-list";
    document.body.append(other);
    fireEvent.blur(hour, { relatedTarget: other });

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    other.remove();
  });
});

describe("ItineraryEditor: removing a stop and saving a time", () => {
  it("moves the focus to the Add button of its day when a stop is removed", async () => {
    fetchMock.mockImplementation(
      async () => new Response(null, { status: 204 })
    );
    render(<ItineraryEditor {...base} />);
    await chooseDay(2);

    await removeStop("Place D");

    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "Add a place to Day 2" })
      )
    );
    expect(screen.queryByText("Place D")).toBeNull();
  });

  it("keeps the time field closed to changes while the time is saved", async () => {
    let finish: (response: Response) => void = () => {};
    fetchMock.mockImplementation(
      () => new Promise<Response>((resolve) => (finish = resolve))
    );
    render(<ItineraryEditor {...base} />);
    await chooseDay(2);
    await openStop("Place D");

    await chooseOption("Visit time of Place D hour", "10");
    await leaveTimeField();
    await openStop("Place D");

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(
      screen
        .getByRole("combobox", { name: "Visit time of Place D hour" })
        .hasAttribute("disabled")
    ).toBe(true);

    finish(json({ stops }));
    // The stop has a time now: its block moved out of Without a time, and a block that moves closes its popover
    await waitFor(() => expect(screen.queryByText("Saving…")).toBeNull());
    await openStop("Place D");
    await waitFor(() =>
      expect(
        screen
          .getByRole("combobox", { name: "Visit time of Place D hour" })
          .hasAttribute("disabled")
      ).toBe(false)
    );
  });
});

describe("the map", () => {
  it("adds a place of the city to the chosen day", async () => {
    render(<ItineraryEditor {...base} />);

    await userEvent.click(
      screen.getByRole("button", { name: "Add to Day 1 (louvre)" })
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const body = JSON.parse(
      (fetchMock.mock.calls[0][1] as RequestInit).body as string
    );
    expect(body).toMatchObject({ dayId: "d1", placeId: "louvre" });
  });

  it("says a place that is already on the trip is planned, without calling the API", async () => {
    render(<ItineraryEditor {...base} />);

    await userEvent.click(
      screen.getByRole("button", { name: "Add to Day 1 (p-A)" })
    );

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("a stop of a catalog place", () => {
  const withLouvre = [{ ...stop("L", "d1", 9), placeId: "louvre" }];

  it("shows its rating and reviews, and a link to its page", async () => {
    render(<ItineraryEditor {...base} initialStops={withLouvre} />);
    await openStop("Place L");

    expect(screen.getByText(/3 reviews/)).toBeTruthy();
    const link = screen.getByRole("link", { name: /Details and reviews of/ });
    expect(link.getAttribute("href")).toBe("/places/louvre");
  });

  it("has no link for a place that is not in the catalog", async () => {
    render(<ItineraryEditor {...base} />);
    await openStop("Place A");

    expect(screen.queryByRole("link", { name: /Details/ })).toBeNull();
  });
});

describe("the saved places panel", () => {
  it("adds a saved place of the city to the chosen day", async () => {
    savedPlaces.value = {
      status: "ready",
      reload: vi.fn(),
      saved: [
        {
          type: "WISHLIST",
          savedAt: "2026-11-01T10:00:00Z",
          place: { id: "louvre", name: "Louvre", category: "MUSEUM" },
        },
      ],
    };
    render(<ItineraryEditor {...base} />);
    await userEvent.click(tab("Saved"));

    await userEvent.click(
      screen.getByRole("button", { name: "Add Louvre to Day 1" })
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const body = JSON.parse(
      (fetchMock.mock.calls[0][1] as RequestInit).body as string
    );
    expect(body).toMatchObject({ dayId: "d1", placeId: "louvre" });
  });

  it("is not on the page outside the saved places provider", () => {
    render(<ItineraryEditor {...base} />);

    expect(screen.queryByRole("tab", { name: "Saved" })).toBeNull();
    expect(screen.queryByText(/Your saved places in/)).toBeNull();
  });
});

describe("ItineraryEditor: trip price summary", () => {
  it("shows the average price, unknown prices and over-budget warning", async () => {
    const pricedStops = stops.map((item, index) => ({
      ...item,
      place: {
        ...item.place,
        priceLevel: index === 0 ? "€€" : index === 1 ? "€€€" : null,
      },
    }));

    render(
      <ItineraryEditor {...base} initialStops={pricedStops} budgetLevel="€" />
    );

    expect(screen.getByText("2.5 / 3")).toBeTruthy();
    expect(screen.getByText("Trip budget")).toBeTruthy();

    expect(
      screen.getByText("Warning: the average trip price exceeds your budget.")
    ).toBeTruthy();

    expect(
      screen.getByText(
        "2 stops have an unknown price and are excluded from the average."
      )
    ).toBeTruthy();

    await openStop("Place A");
    expect(screen.getByText("Price: €€")).toBeTruthy();
    await openStop("Place B");
    expect(screen.getByText("Price: €€€")).toBeTruthy();
  });

  it("does not show a warning when the average is within budget", () => {
    const pricedStops = [
      {
        ...stop("A", "d1", 1),
        place: {
          ...stop("A", "d1", 1).place,
          priceLevel: "€",
        },
      },
      {
        ...stop("B", "d1", 2),
        place: {
          ...stop("B", "d1", 2).place,
          priceLevel: "€€",
        },
      },
    ];

    render(
      <ItineraryEditor {...base} initialStops={pricedStops} budgetLevel="€€" />
    );

    expect(screen.getByText("1.5 / 3")).toBeTruthy();

    expect(
      screen.queryByText("Warning: the average trip price exceeds your budget.")
    ).toBeNull();
  });

  it("shows an unknown average when no stops have known prices", async () => {
    render(<ItineraryEditor {...base} budgetLevel="€" />);

    expect(screen.getByText("Unknown")).toBeTruthy();

    expect(
      screen.getByText(
        "4 stops have an unknown price and are excluded from the average."
      )
    ).toBeTruthy();

    expect(
      screen.queryByText("Warning: the average trip price exceeds your budget.")
    ).toBeNull();

    for (const name of ["Place A", "Place B", "Place C"]) {
      await openStop(name);
      expect(screen.getAllByText("Price unknown")).toHaveLength(1);
    }
    expect(screen.queryByText(/Price: Price unknown/)).toBeNull();
  });

  it("treats a budget that is not €, €€ or €€€ as not set", () => {
    const pricedStops = [
      {
        ...stop("A", "d1", 1),
        place: { ...stop("A", "d1", 1).place, priceLevel: "€€€" },
      },
    ];

    render(
      <ItineraryEditor
        {...base}
        initialStops={pricedStops}
        budgetLevel="FREE"
      />
    );

    expect(screen.getByText("Not set")).toBeTruthy();
    expect(
      screen.queryByText("Warning: the average trip price exceeds your budget.")
    ).toBeNull();
  });

  it("updates the average and warning when a stop is removed", async () => {
    const pricedStops = [
      {
        ...stop("A", "d1", 1),
        place: {
          ...stop("A", "d1", 1).place,
          priceLevel: "€",
        },
      },
      {
        ...stop("B", "d1", 2),
        place: {
          ...stop("B", "d1", 2).place,
          priceLevel: "€€€",
        },
      },
    ];

    fetchMock.mockImplementation(
      async () => new Response(null, { status: 204 })
    );

    render(
      <ItineraryEditor {...base} initialStops={pricedStops} budgetLevel="€" />
    );

    // Initially: (1 + 3) / 2 = 2.0, above the budget.
    expect(screen.getByText("2.0 / 3")).toBeTruthy();
    expect(
      screen.getByText("Warning: the average trip price exceeds your budget.")
    ).toBeTruthy();

    // Remove the expensive stop.
    await removeStop("Place B");

    // Remaining average: 1.0, equal to the budget.
    await waitFor(() => {
      expect(screen.getByText("1.0 / 3")).toBeTruthy();
    });

    expect(
      screen.queryByText("Warning: the average trip price exceeds your budget.")
    ).toBeNull();
  });

  it("updates the average and warning when a stop is added", async () => {
    const initial = [
      {
        ...stop("A", "d1", 1),
        place: {
          ...stop("A", "d1", 1).place,
          priceLevel: "€",
        },
      },
    ];

    const expensiveStop = {
      ...stop("B", "d1", 2),
      place: {
        ...stop("B", "d1", 2).place,
        priceLevel: "€€€",
      },
    };

    fetchMock.mockImplementation(async () =>
      json({ stops: [...initial, expensiveStop] })
    );

    render(
      <ItineraryEditor
        {...base}
        initialStops={initial}
        budgetLevel="€"
        cityPlaces={[
          {
            ...cityPlaces[0],
            id: expensiveStop.placeId,
            name: expensiveStop.place.name,
            priceLevel: "€€€",
          },
        ]}
      />
    );

    // Initially: 1.0, equal to the budget.
    expect(screen.getByText("1.0 / 3")).toBeTruthy();
    expect(
      screen.queryByText("Warning: the average trip price exceeds your budget.")
    ).toBeNull();

    // Add the expensive place from the map.
    await userEvent.click(
      screen.getByRole("button", {
        name: "Add to Day 1 (p-B)",
      })
    );

    // New average: (1 + 3) / 2 = 2.0.
    await waitFor(() => {
      expect(screen.getByText("2.0 / 3")).toBeTruthy();
    });

    expect(
      screen.getByText("Warning: the average trip price exceeds your budget.")
    ).toBeTruthy();
  });
});

describe("the nearby places of a stop (US-E5-01, #64)", () => {
  // The stops are at 41.1, -8.6. 0.003 degrees north is about 334 m.
  const nearby: PlaceItem[] = [
    {
      id: "cafe",
      name: "Cafe Near",
      category: PlaceCategory.CAFE,
      address: "Rua 2",
      latitude: 41.103,
      longitude: -8.6,
      averageRating: 4.6,
      reviewCount: 12,
    },
    {
      // The place of the stop B: it is on the trip, so it is not suggested.
      id: "p-B",
      name: "Place B",
      category: PlaceCategory.MUSEUM,
      address: "Rua 1",
      latitude: 41.102,
      longitude: -8.6,
      averageRating: 5,
      reviewCount: 30,
    },
  ];
  const props = { ...base, cityPlaces: [...cityPlaces, ...nearby] };

  const openNearby = async (name: string) => {
    await openStop(name);
    await userEvent.click(
      screen.getByRole("button", { name: `Nearby places for ${name}` })
    );
  };

  it("has a Nearby button on each stop, and no Nearby tab before it is used", async () => {
    render(<ItineraryEditor {...props} />);

    for (const name of ["Place A", "Place B", "Place C"]) {
      await openStop(name);
      expect(
        screen.getAllByRole("button", { name: /^Nearby places for / })
      ).toHaveLength(1);
    }
    expect(screen.queryByRole("tab", { name: "Nearby" })).toBeNull();
  });

  it("opens the Nearby tab for that stop, with the focus on its first control", async () => {
    render(<ItineraryEditor {...props} />);

    await openNearby("Place A");

    expect(tab("Nearby").getAttribute("aria-selected")).toBe("true");
    expect(
      screen.getByRole("heading", { level: 2, name: "Near Place A" })
    ).toBeTruthy();
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText("Type"))
    );
  });

  it("suggests places of the city near the stop, and not the ones already on the trip", async () => {
    render(<ItineraryEditor {...props} />);

    await openNearby("Place A");

    const list = screen
      .getAllByRole("heading", { level: 3 })
      .map((h) => h.textContent);
    expect(list).toContain("Cafe Near");
    expect(list).not.toContain("Place B");
    expect(screen.queryByText("Louvre")).toBeNull();
  });

  it("adds a suggestion to the day of that stop, without a visit time", async () => {
    render(<ItineraryEditor {...props} />);
    await chooseDay(2);
    await openNearby("Place D");

    await userEvent.click(
      screen.getByRole("button", { name: "Add to Day 2 (Cafe Near)" })
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const body = JSON.parse(
      (fetchMock.mock.calls[0][1] as RequestInit).body as string
    );
    expect(body).toEqual({ dayId: "d2", placeId: "cafe" });
  });

  it("does not use the visit time typed in the search above the map", async () => {
    render(<ItineraryEditor {...props} />);
    await openSearch();
    await chooseTime("Visit time (optional)", "10:00");
    await openNearby("Place A");

    await userEvent.click(
      screen.getByRole("button", { name: "Add to Day 1 (Cafe Near)" })
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const body = JSON.parse(
      (fetchMock.mock.calls[0][1] as RequestInit).body as string
    );
    expect(body).not.toHaveProperty("visitTime");
  });

  it("still adds to the day of the stop after another day is chosen", async () => {
    render(<ItineraryEditor {...props} />);
    await chooseDay(2);
    await openNearby("Place D");
    await chooseDay(1);

    await userEvent.click(
      screen.getByRole("button", { name: "Add to Day 2 (Cafe Near)" })
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const body = JSON.parse(
      (fetchMock.mock.calls[0][1] as RequestInit).body as string
    );
    expect(body.dayId).toBe("d2");
    await waitFor(() =>
      expect(screen.getByText("Cafe Near was added to Day 2.")).toBeTruthy()
    );
  });

  it("searches around the stop it was opened for, and leaves out places planned on other days", async () => {
    // D is about 11 km north of the stops of Day 1. Cafe D and the place of B are near D.
    const farStops = stops.map((item) =>
      item.id === "D"
        ? { ...item, place: { ...item.place, latitude: 41.2 } }
        : item
    );
    const nearD: PlaceItem[] = [
      { ...nearby[0], id: "cafe-d", name: "Cafe D", latitude: 41.203 },
      { ...nearby[1], latitude: 41.201 },
    ];
    render(
      <ItineraryEditor
        {...base}
        initialStops={farStops}
        cityPlaces={[...cityPlaces, nearby[0], ...nearD]}
      />
    );
    await chooseDay(2);
    await openNearby("Place D");

    expect(
      screen.getByRole("heading", { level: 2, name: "Near Place D" })
    ).toBeTruthy();
    const list = screen
      .getAllByRole("heading", { level: 3 })
      .map((h) => h.textContent);
    expect(list).toEqual(["Cafe D"]);
  });

  it("starts with All types when Nearby is opened for another stop", async () => {
    render(<ItineraryEditor {...props} />);
    await openNearby("Place A");
    await chooseOption("Type", "Cafe");

    await openNearby("Place B");

    expect(screen.getByRole("combobox", { name: "Type" }).textContent).toBe(
      "All types"
    );
  });

  it("cannot add a second time while the first add is saving", async () => {
    let release: (response: Response) => void = () => {};
    fetchMock.mockImplementationOnce(
      () => new Promise<Response>((resolve) => (release = resolve))
    );
    render(<ItineraryEditor {...props} />);
    await openNearby("Place A");
    const add = screen.getByRole("button", {
      name: "Add to Day 1 (Cafe Near)",
    }) as HTMLButtonElement;

    await userEvent.click(add);

    // The place is on the plan at once, so its button is gone and a second click cannot happen.
    expect(add.isConnected).toBe(false);
    expect(
      screen.queryByRole("button", { name: "Add to Day 1 (Cafe Near)" })
    ).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: "POST" });
    release(json({ stops }));
  });

  it("says the place was added, and puts the focus back on the type filter", async () => {
    render(<ItineraryEditor {...props} />);
    await openNearby("Place A");

    await userEvent.click(
      screen.getByRole("button", { name: "Add to Day 1 (Cafe Near)" })
    );

    await waitFor(() =>
      expect(screen.getByText("Cafe Near was added to Day 1.")).toBeTruthy()
    );
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText("Type"))
    );
  });

  it("goes back to the map when the stop is gone", async () => {
    const { rerender } = render(<ItineraryEditor {...props} />);
    await openNearby("Place A");

    rerender(
      <ItineraryEditor
        {...props}
        initialStops={stops.filter((item) => item.id !== "A")}
      />
    );

    expect(screen.queryByRole("tab", { name: "Nearby" })).toBeNull();
    expect(tab("Search and map").getAttribute("aria-selected")).toBe("true");
  });
});

describe("where an error is shown (#186, AC3 of #185)", () => {
  it("shows the error of a stop inside the plan, next to the stop", async () => {
    fetchMock.mockImplementation(async () => json({ error: "x" }, 500));
    render(<ItineraryEditor {...base} />);

    await removeStop("Place A");

    const alert = await screen.findByRole("alert");
    expect(
      within(screen.getByRole("region", { name: "Plan" })).getByRole("alert")
    ).toBe(alert);
  });

  it("shows the error of the finder inside the finder", async () => {
    render(<ItineraryEditor {...base} />);

    await userEvent.click(
      screen.getByRole("button", { name: "Add to Day 1 (p-A)" })
    );

    const alert = await screen.findByRole("alert");
    expect(
      within(screen.getByRole("region", { name: "Find places" })).getByRole(
        "alert"
      )
    ).toBe(alert);
  });

  it("does not say all changes are saved while an error is shown", async () => {
    fetchMock.mockImplementation(async () => json({ error: "x" }, 500));
    render(<ItineraryEditor {...base} />);

    await removeStop("Place A");

    await screen.findByRole("alert");
    expect(screen.queryByText("All stops saved")).toBeNull();
  });
});

describe("the button that leaves the editor", () => {
  beforeEach(() => {
    router.push.mockClear();
    router.refresh.mockClear();
  });

  it("waits for a save that is going on before it leaves", async () => {
    let finish: (response: Response) => void = () => {};
    fetchMock.mockImplementation(
      () => new Promise<Response>((resolve) => (finish = resolve))
    );
    render(<ItineraryEditor {...base} />);
    await openStop("Place A");
    await userEvent.click(move("Move down", "Place A"));

    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(router.push).not.toHaveBeenCalled();

    finish(json({ stops }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/trips"));
  });

  it("does not leave when a save fails, and shows the error", async () => {
    let finish: (response: Response) => void = () => {};
    fetchMock.mockImplementation(
      () => new Promise<Response>((resolve) => (finish = resolve))
    );
    render(<ItineraryEditor {...base} />);
    await openStop("Place A");
    await userEvent.click(move("Move down", "Place A"));

    // Done is pressed while the save is still in flight, then the save fails.
    const done = screen.getByRole("button", {
      name: "Done",
    }) as HTMLButtonElement;
    expect(done.disabled).toBe(false);
    await userEvent.click(done);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // The click was taken (the button waits), and the page has not left.
    expect(done.disabled).toBe(true);
    expect(router.push).not.toHaveBeenCalled();
    finish(json({ error: "x" }, 500));

    expect(await screen.findByRole("alert")).toBeTruthy();
    const leave = await screen.findByRole("button", { name: "Leave anyway" });
    await waitFor(() =>
      expect((leave as HTMLButtonElement).disabled).toBe(false)
    );
    expect(router.push).not.toHaveBeenCalled();
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("is called Done: the changes are saved one by one, so it does not save the trip", () => {
    render(<ItineraryEditor {...base} />);

    expect(screen.getByRole("button", { name: "Done" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Save trip" })).toBeNull();
  });
});

describe("removing a stop is immediate", () => {
  it("removes on the first click, with no question, and says so", async () => {
    fetchMock.mockImplementation(
      async () => new Response(null, { status: 204 })
    );
    render(<ItineraryEditor {...base} />);

    await removeStop("Place A");

    expect(screen.queryByText("Place A")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Confirm remove Place A" })
    ).toBeNull();
    await waitFor(() =>
      expect(screen.getByText("Place A was removed from Day 1.")).toBeTruthy()
    );
  });
});

describe("after a refused change (#186, review)", () => {
  const refuse = () =>
    fetchMock.mockImplementation(async () => json({ error: "x" }, 500));

  it("says Leave anyway instead of Done while the last change is not saved", async () => {
    refuse();
    render(<ItineraryEditor {...base} />);

    await removeStop("Place A");

    await screen.findByRole("alert");
    expect(screen.getByRole("button", { name: "Leave anyway" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Done" })).toBeNull();
  });

  it("forgets the error when another day is chosen", async () => {
    refuse();
    render(<ItineraryEditor {...base} />);
    await removeStop("Place A");
    await screen.findByRole("alert");

    await chooseDay(2);

    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("button", { name: "Done" })).toBeTruthy();
  });

  it("forgets the error when another place finder is chosen", async () => {
    refuse();
    render(<ItineraryEditor {...base} />);
    await removeStop("Place A");
    await screen.findByRole("alert");

    await openSearch();

    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("puts the stop back when its removal is refused", async () => {
    refuse();
    render(<ItineraryEditor {...base} />);

    await removeStop("Place A");

    await screen.findByRole("alert");
    expect(screen.getByText("Place A")).toBeTruthy();
  });
});

describe("ItineraryEditor: stop warnings (#67)", () => {
  const openingWarning = "Warning: visit is outside the place's opening hours.";

  const personalWarning =
    "Warning: visit is outside your preferred daily hours.";

  function scheduledStop(
    time: string | null,
    openingHours: string | null = "09:00-18:00"
  ): EditorStop {
    const original = stop("A", "d1", 1, time);

    return {
      ...original,
      place: {
        ...original.place,
        openingHours,
      },
    };
  }

  it("warns when a visit is outside the place's opening hours", async () => {
    render(
      <ItineraryEditor {...base} initialStops={[scheduledStop("20:00")]} />
    );
    await openStop("Place A");

    expect(screen.getByText(openingWarning)).toBeTruthy();
  });

  it("does not warn when a visit is within opening hours", async () => {
    render(
      <ItineraryEditor {...base} initialStops={[scheduledStop("10:00")]} />
    );
    await openStop("Place A");

    expect(screen.queryByText(openingWarning)).toBeNull();
    expect(screen.queryByText("Opening hours unknown.")).toBeNull();
  });

  it("shows unknown opening hours without claiming the place is closed", async () => {
    render(
      <ItineraryEditor
        {...base}
        initialStops={[scheduledStop("20:00", null)]}
      />
    );
    await openStop("Place A");

    expect(screen.getByText("Opening hours unknown.")).toBeTruthy();
    expect(screen.queryByText(openingWarning)).toBeNull();
  });

  it("shows unknown opening hours when the hours cannot be interpreted", async () => {
    render(
      <ItineraryEditor
        {...base}
        initialStops={[scheduledStop("20:00", "not available")]}
      />
    );
    await openStop("Place A");

    expect(screen.getByText("Opening hours unknown.")).toBeTruthy();
    expect(screen.queryByText(openingWarning)).toBeNull();
  });

  it("does not show opening hours warnings without a visit time", async () => {
    render(<ItineraryEditor {...base} initialStops={[scheduledStop(null)]} />);
    await openStop("Place A");

    expect(screen.queryByText(openingWarning)).toBeNull();
    expect(screen.queryByText("Opening hours unknown.")).toBeNull();
  });

  describe("when the limits are changed in the Limits dialog", () => {
    const saveLimits = async (
      start: string | null,
      end: string | null,
      clear = false
    ) => {
      await userEvent.click(
        screen.getByRole("button", { name: "Edit limits" })
      );
      const dialog = within(screen.getByRole("dialog", { name: "Limits" }));
      if (clear) {
        await userEvent.click(
          dialog.getByRole("button", { name: "Clear hours" })
        );
      }
      if (start !== null) {
        await chooseTime("Day start", start);
      }
      if (end !== null) {
        await chooseTime("Day end", end);
      }
      await userEvent.click(
        dialog.getByRole("button", { name: "Save limits" })
      );
    };

    it("warns at once, without a reload, once the limits are saved", async () => {
      fetchMock.mockResolvedValueOnce(
        json({ budgetLevel: null, dayStart: "09:00", dayEnd: "20:00" })
      );
      render(
        <ItineraryEditor
          {...base}
          initialStops={[scheduledStop("21:30", "09:00-23:30")]}
        />
      );
      expect(screen.queryByText(personalWarning)).toBeNull();

      await saveLimits("09:00", "20:00");
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      await openStop("Place A");

      expect(await screen.findByText(personalWarning)).toBeTruthy();
    });

    it("stops warning at once when the limits are cleared", async () => {
      fetchMock.mockResolvedValueOnce(
        json({ budgetLevel: null, dayStart: null, dayEnd: null })
      );
      render(
        <ItineraryEditor
          {...base}
          dayStart="09:00"
          dayEnd="20:00"
          initialStops={[scheduledStop("21:30", "09:00-23:30")]}
        />
      );
      await openStop("Place A");
      expect(screen.getByText(personalWarning)).toBeTruthy();

      await saveLimits(null, null, true);
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      await openStop("Place A");

      await waitFor(() =>
        expect(screen.queryByText(personalWarning)).toBeNull()
      );
    });
  });

  it("warns when a visit is outside the preferred daily hours", async () => {
    render(
      <ItineraryEditor
        {...base}
        initialStops={[scheduledStop("21:30")]}
        dayStart="09:00"
        dayEnd="20:00"
      />
    );
    await openStop("Place A");

    expect(screen.getByText(personalWarning)).toBeTruthy();
  });

  it("does not warn when a visit is within preferred daily hours", async () => {
    render(
      <ItineraryEditor
        {...base}
        initialStops={[scheduledStop("10:00")]}
        dayStart="09:00"
        dayEnd="20:00"
      />
    );
    await openStop("Place A");

    expect(screen.queryByText(personalWarning)).toBeNull();
    expect(screen.queryByText(openingWarning)).toBeNull();
  });

  it("does not warn when a visit starts or ends exactly at a personal time boundary", async () => {
    render(
      <ItineraryEditor
        {...base}
        initialStops={[
          scheduledStop("09:00"),
          {
            ...scheduledStop("19:00"),
            durationMinutes: 60,
            id: "B",
            placeId: "p-B",
            position: 2,
            place: { ...scheduledStop("19:00").place, name: "Place B" },
          },
        ]}
        dayStart="09:00"
        dayEnd="20:00"
      />
    );
    await openStop("Place A");

    expect(screen.queryByText(personalWarning)).toBeNull();
    await openStop("Place B");
    expect(screen.queryByText(personalWarning)).toBeNull();
  });

  it("does not apply personal hour restrictions when no limits are set", async () => {
    render(
      <ItineraryEditor
        {...base}
        initialStops={[scheduledStop("21:30")]}
        dayStart={null}
        dayEnd={null}
      />
    );
    await openStop("Place A");

    expect(screen.queryByText(personalWarning)).toBeNull();
  });

  it("checks only the start time when there is no end limit", async () => {
    render(
      <ItineraryEditor
        {...base}
        initialStops={[scheduledStop("08:00")]}
        dayStart="09:00"
        dayEnd={null}
      />
    );
    await openStop("Place A");

    expect(screen.getByText(personalWarning)).toBeTruthy();
  });

  it("does not warn after the start time when there is no end limit", async () => {
    render(
      <ItineraryEditor
        {...base}
        initialStops={[scheduledStop("21:30")]}
        dayStart="09:00"
        dayEnd={null}
      />
    );
    await openStop("Place A");

    expect(screen.queryByText(personalWarning)).toBeNull();
  });

  it("checks only the end time when there is no start limit", async () => {
    render(
      <ItineraryEditor
        {...base}
        initialStops={[scheduledStop("21:30")]}
        dayStart={null}
        dayEnd="20:00"
      />
    );
    await openStop("Place A");

    expect(screen.getByText(personalWarning)).toBeTruthy();
  });

  it("does not warn before the end time when there is no start limit", async () => {
    render(
      <ItineraryEditor
        {...base}
        initialStops={[scheduledStop("08:00")]}
        dayStart={null}
        dayEnd="20:00"
      />
    );
    await openStop("Place A");

    expect(screen.queryByText(personalWarning)).toBeNull();
  });

  it("can show both warnings independently for the same visit", async () => {
    render(
      <ItineraryEditor
        {...base}
        initialStops={[scheduledStop("21:30")]}
        dayStart="09:00"
        dayEnd="20:00"
      />
    );
    await openStop("Place A");

    expect(screen.getByText(openingWarning)).toBeTruthy();
    expect(screen.getByText(personalWarning)).toBeTruthy();
  });

  it("removes the warnings after a valid visit time is saved", async () => {
    const initial = scheduledStop("21:30");
    const updated = scheduledStop("10:00");

    fetchMock.mockImplementation(async () => json({ stops: [updated] }));

    render(
      <ItineraryEditor
        {...base}
        initialStops={[initial]}
        dayStart="09:00"
        dayEnd="20:00"
      />
    );
    await openStop("Place A");

    expect(screen.getByText(openingWarning)).toBeTruthy();
    expect(screen.getByText(personalWarning)).toBeTruthy();

    await chooseTime("Visit time of Place A", "10:00");
    await leaveTimeField();

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalled();
    });

    await openStop("Place A");
    await waitFor(() => {
      expect(screen.queryByText(openingWarning)).toBeNull();
      expect(screen.queryByText(personalWarning)).toBeNull();
    });

    expect(shownTime("Visit time of Place A")).toBe("10:00");
  });
});

// @covers US-E8-01 AC3 AC8 AC9
describe("ItineraryEditor: Generate itinerary (#76)", () => {
  const generatedStops = [
    stop("X", "d1", 1, "09:00"),
    stop("Y", "d1", 2, "10:30"),
    stop("Z", "d2", 1, "09:00"),
  ];
  const generatedSettings = {
    budgetLevel: "€€",
    dayStart: "09:00",
    dayEnd: "20:00",
  };

  async function generate(confirm: boolean) {
    await userEvent.click(
      screen.getByRole("button", { name: "Generate itinerary" })
    );
    const dialog = within(screen.getByRole("dialog"));
    await userEvent.click(dialog.getByRole("button", { name: "€€" }));
    await userEvent.click(dialog.getByRole("button", { name: "Generate" }));
    if (confirm) {
      await userEvent.click(
        screen.getByRole("button", { name: "Replace and generate" })
      );
    }
  }

  it("asks before it replaces the stops, then shows the generated ones with the saved limits (AC9)", async () => {
    fetchMock.mockResolvedValue(
      json({ stops: generatedStops, settings: generatedSettings })
    );
    render(<ItineraryEditor {...base} />);
    expect(screen.getByText("Place B")).toBeTruthy();

    await generate(true);

    await waitFor(() => expect(screen.queryByText("Place B")).toBeNull());
    expect(screen.getByText("Place X")).toBeTruthy();
    expect(screen.getByText("Place Y")).toBeTruthy();
    expect(
      within(screen.getByRole("region", { name: "Limits" })).getByText(
        "09:00–20:00"
      )
    ).toBeTruthy();
    expect(
      screen.getByText("Itinerary generated: 3 stops.", { selector: "p" })
    ).toBeTruthy();

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/trips/t1/generate");
    expect(JSON.parse(init.body)).toMatchObject({
      budgetLevel: "€€",
      replace: true,
    });
  });

  it("generates without asking when the trip has no stops", async () => {
    fetchMock.mockResolvedValue(
      json({ stops: generatedStops, settings: generatedSettings })
    );
    render(<ItineraryEditor {...base} initialStops={[]} />);

    await generate(false);

    await waitFor(() => expect(screen.getByText("Place X")).toBeTruthy());
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).replace).toBe(false);
  });

  it("says which wishlist places fit no day, and says nothing when all of them did (AC3)", async () => {
    fetchMock.mockResolvedValueOnce(
      json({
        stops: generatedStops,
        settings: generatedSettings,
        leftOut: [
          { id: "w1", name: "Casa da Música" },
          { id: "w2", name: "Serralves" },
        ],
      })
    );
    render(<ItineraryEditor {...base} initialStops={[]} />);

    await generate(false);

    expect(
      await screen.findByText(
        /2 wishlist places did not fit any day and were left out: Casa da Música, Serralves\./
      )
    ).toBeTruthy();

    fetchMock.mockResolvedValueOnce(
      json({ stops: generatedStops, settings: generatedSettings, leftOut: [] })
    );
    await generate(true);

    await waitFor(() =>
      expect(screen.queryByText(/did not fit any day/)).toBeNull()
    );
  });

  it("keeps the stops it had when the generation fails", async () => {
    fetchMock.mockResolvedValue(
      json({ error: "No place of these types", reason: "NO_PLACES" }, 422)
    );
    render(<ItineraryEditor {...base} />);

    await generate(true);

    expect(await screen.findByText(/No place of these types/)).toBeTruthy();
    expect(screen.getByText("Place B")).toBeTruthy();
  });

  it("edits a generated itinerary like a manual one (AC8)", async () => {
    fetchMock.mockResolvedValueOnce(
      json({ stops: generatedStops, settings: generatedSettings })
    );
    render(<ItineraryEditor {...base} />);
    await generate(true);
    await waitFor(() => expect(screen.getByText("Place X")).toBeTruthy());

    // A removal answers 204, then the page reads the stops again
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(
        json({ stops: [generatedStops[1], generatedStops[2]] })
      );
    await removeStop("Place X");

    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Remove Place X" })
      ).toBeNull()
    );
    await openStop("Place Y");
    expect(screen.getByRole("button", { name: "Remove Place Y" })).toBeTruthy();
    expect(fetchMock.mock.calls[1][0]).toBe("/api/trips/t1/stops/X");
    expect(fetchMock.mock.calls[1][1].method).toBe("DELETE");
  });
});

/** What a select of the time picker of a stop shows: "--" for an empty hour, nothing for an empty minute. */
function timeText(place: string, part: "hour" | "minute") {
  return screen.getByRole("combobox", {
    name: `Visit time of ${place} ${part}`,
  }).textContent;
}

describe("ItineraryEditor: removing the time of a stop", () => {
  const removeTime = (name: string) =>
    screen.getByRole("button", { name: `Remove the time of ${name}` });

  it("has the x only on the stops that have a time", async () => {
    render(<ItineraryEditor {...base} />);

    // Day 1: A has no time, B is at 09:00, C at 11:00
    await openStop("Place A");
    expect(
      screen.queryByRole("button", { name: "Remove the time of Place A" })
    ).toBeNull();
    await openStop("Place B");
    expect(removeTime("Place B")).toBeTruthy();
    await openStop("Place C");
    expect(removeTime("Place C")).toBeTruthy();
  });

  it("does not take the focus from the time field, so a blur-save cannot swallow the click", async () => {
    render(<ItineraryEditor {...base} />);
    await openStop("Place B");

    // fireEvent answers false when the handler called preventDefault
    expect(fireEvent.mouseDown(removeTime("Place B"))).toBe(false);
  });

  it("saves no time at once and keeps the stop where it is", async () => {
    const [a, b, c] = stops;
    fetchMock.mockResolvedValueOnce(
      json({ stops: [a, { ...b, visitTime: null }, c, stops[3]] })
    );
    render(<ItineraryEditor {...base} />);
    await openStop("Place B");

    await userEvent.click(removeTime("Place B"));

    // The stop is in Without a time now, and a block that moves closes its popover
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await openStop("Place B");
    await waitFor(() => expect(timeText("Place B", "hour")).toBe("--"));
    expect(timeText("Place B", "minute")).toBe("");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/trips/t1/stops/B");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body)).toEqual({ visitTime: null });
    expect(screen.getByText("Place B has no time now.")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Remove the time of Place B" })
    ).toBeNull();
  });

  it("keeps the time and shows the error when the server refuses", async () => {
    fetchMock.mockResolvedValueOnce(json({ error: "x" }, 500));
    render(<ItineraryEditor {...base} />);
    await openStop("Place B");

    await userEvent.click(removeTime("Place B"));

    expect(await screen.findByRole("alert")).toBeTruthy();
    await openStop("Place B");
    expect(timeText("Place B", "hour")).toBe("09");
    expect(timeText("Place B", "minute")).toBe("00");
  });

  it("drops a time that was typed and not saved, without a request", async () => {
    render(<ItineraryEditor {...base} />);
    await openStop("Place A");

    await chooseOption("Visit time of Place A hour", "13");
    expect(timeText("Place A", "hour")).toBe("13");
    await userEvent.click(removeTime("Place A"));

    expect(timeText("Place A", "hour")).toBe("--");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("ItineraryEditor: search and map in one view, and Open in map", () => {
  const saved = (id: string, name: string) => ({
    type: "WISHLIST" as const,
    savedAt: "2026-11-01T10:00:00Z",
    place: { id, name, category: "MUSEUM" },
  });

  it("has no separate Search tab: the search is above the map", () => {
    render(<ItineraryEditor {...base} />);

    expect(screen.queryByRole("tab", { name: "Search" })).toBeNull();
    expect(screen.queryByRole("tab", { name: "Map" })).toBeNull();
    expect(tab("Search and map").getAttribute("aria-selected")).toBe("true");

    const search = screen.getByLabelText("Place");
    const map = screen.getByTestId("map");
    expect(
      search.compareDocumentPosition(map) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      screen.getByRole("combobox", { name: "Visit time (optional) hour" })
    ).toBeTruthy();
  });

  it("opens the map on a saved place and opens its pin", async () => {
    savedPlaces.value = {
      status: "ready",
      reload: vi.fn(),
      saved: [saved("louvre", "Louvre")],
    };
    render(<ItineraryEditor {...base} />);
    await userEvent.click(tab("Saved"));
    expect(screen.queryByTestId("map")).toBeNull();

    await userEvent.click(
      screen.getByRole("button", { name: "Open Louvre in the map" })
    );

    expect(tab("Search and map").getAttribute("aria-selected")).toBe("true");
    const map = screen.getByTestId("map");
    expect(map.getAttribute("data-center")).toBe("48.86,2.33");
    expect(map.getAttribute("data-open-pin")).toBe("louvre");
    // Nothing is added by looking at it
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not ask the map to move again when the person comes back to the map tab", async () => {
    savedPlaces.value = {
      status: "ready",
      reload: vi.fn(),
      saved: [saved("louvre", "Louvre")],
    };
    render(<ItineraryEditor {...base} />);
    await userEvent.click(tab("Saved"));
    await userEvent.click(
      screen.getByRole("button", { name: "Open Louvre in the map" })
    );
    await userEvent.click(tab("Saved"));

    await userEvent.click(tab("Search and map"));

    const map = screen.getByTestId("map");
    expect(map.getAttribute("data-center")).toBe("");
    expect(map.getAttribute("data-open-pin")).toBe("");
  });
});

// @covers US-E4-01 AC21 AC22 AC23
describe("taking a removal back (Undo button, Ctrl+Z and the message)", () => {
  // The server answers with the stops it has: without Place A after the DELETE, with it after the POST.
  const ok = () => {
    let removed = false;
    fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => {
      if (init?.method === "DELETE") {
        removed = true;
        return new Response(null, { status: 204 });
      }
      if (init?.method === "POST") removed = false;
      return json({ stops: removed ? stops.slice(1) : stops });
    });
  };
  // The toolbar button comes first in the page; the message has its own Undo action after it.
  const undoButton = () => screen.getAllByRole("button", { name: "Undo" })[0];

  async function removeA() {
    render(<ItineraryEditor {...base} />);
    await removeStop("Place A");
    await waitFor(() =>
      expect((undoButton() as HTMLButtonElement).disabled).toBe(false)
    );
  }

  it("has an Undo button that is disabled until something can be taken back", () => {
    render(<ItineraryEditor {...base} />);

    expect((undoButton() as HTMLButtonElement).disabled).toBe(true);
  });

  it("brings a removed stop back when Undo is clicked", async () => {
    ok();
    await removeA();
    expect(screen.queryByText("Place A")).toBeNull();

    await userEvent.click(undoButton());

    expect(await screen.findByText("Place A")).toBeTruthy();
  });

  it("shows a message with an Undo action after a removal, and the action brings the stop back", async () => {
    ok();
    await removeA();

    const toast = (await screen.findAllByText("Place A removed."))[0];
    await userEvent.click(
      within(toast.closest("li") as HTMLElement).getByRole("button", {
        name: "Undo",
      })
    );

    expect(await screen.findByText("Place A")).toBeTruthy();
  });

  it("takes the removal back with Ctrl+Z", async () => {
    ok();
    await removeA();

    await userEvent.keyboard("{Control>}z{/Control}");

    expect(await screen.findByText("Place A")).toBeTruthy();
  });

  it("takes the removal back with Cmd+Z", async () => {
    ok();
    await removeA();

    await userEvent.keyboard("{Meta>}z{/Meta}");

    expect(await screen.findByText("Place A")).toBeTruthy();
  });

  it("ignores Ctrl+Z while the keys are held (event.repeat), and acts on a normal press", async () => {
    ok();
    await removeA();

    fireEvent.keyDown(document.body, { key: "z", ctrlKey: true, repeat: true });
    expect(screen.queryByText("Place A")).toBeNull();

    fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
    expect(await screen.findByText("Place A")).toBeTruthy();
  });

  it("leaves Ctrl+Z to a text field", async () => {
    ok();
    await removeA();
    await userEvent.click(screen.getByLabelText("Place"));

    await userEvent.keyboard("{Control>}z{/Control}");

    expect(screen.queryByText("Place A")).toBeNull();
  });

  it("leaves Ctrl+Z to a time select", async () => {
    ok();
    await removeA();
    await openStop("Place B");
    screen
      .getByRole("combobox", { name: "Visit time of Place B hour" })
      .focus();

    await userEvent.keyboard("{Control>}z{/Control}");

    expect(screen.queryByText("Place A")).toBeNull();
  });

  it("does nothing on Ctrl+Z when there is nothing to take back", async () => {
    render(<ItineraryEditor {...base} />);

    await userEvent.keyboard("{Control>}z{/Control}");

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByText("Place A")).toBeTruthy();
  });

  describe("the Undo action of the message only takes back its own removal", () => {
    const sent = (method: string) =>
      fetchMock.mock.calls.filter(([, init]) => init?.method === method).length;
    const messageAction = async () => {
      const message = (await screen.findAllByText("Place A removed."))[0];
      return within(message.closest("li") as HTMLElement).getByRole("button", {
        name: "Undo",
      });
    };

    it("is gone, and does nothing, once the toolbar Undo took the removal back", async () => {
      ok();
      await removeA();
      const action = await messageAction();

      await userEvent.click(undoButton());
      await screen.findByText("Place A");
      fireEvent.click(action);

      await waitFor(() =>
        expect(screen.queryByText("Place A removed.")).toBeNull()
      );
      expect(sent("POST")).toBe(1);
      expect(sent("DELETE")).toBe(1);
    });

    it("does not take back a move made after the removal", async () => {
      ok();
      await removeA();
      const action = await messageAction();
      await openStop("Place B");
      await userEvent.click(move("Move to the next day", "Place B"));
      await waitFor(() => expect(sent("PATCH")).toBe(1));

      fireEvent.click(action);

      await waitFor(() =>
        expect(screen.queryByText("Place A removed.")).toBeNull()
      );
      expect(sent("PATCH")).toBe(1);
      expect(sent("POST")).toBe(0);
      expect(screen.queryByText("Place A")).toBeNull();
    });

    it("brings its stop back when clicked while a later move is still saving", async () => {
      ok();
      await removeA();
      const action = await messageAction();
      const answered = fetchMock.getMockImplementation()!;
      let finish = () => {};
      const slow = new Promise<void>((resolve) => (finish = resolve));
      fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
        if (init?.method === "PATCH") await slow;
        return answered(url, init);
      });
      await openStop("Place B");
      await userEvent.click(move("Move to the next day", "Place B"));

      fireEvent.click(action);
      finish();

      await waitFor(() => expect(sent("POST")).toBe(1));
      expect(sent("PATCH")).toBe(1);
    });

    it("is not shown when the removal is not saved", async () => {
      fetchMock.mockImplementation(async () => json({ error: "x" }, 500));
      render(<ItineraryEditor {...base} />);

      await removeStop("Place A");

      await screen.findByRole("alert");
      expect(screen.queryByText("Place A removed.")).toBeNull();
    });

    it("takes the removal back once when it is clicked twice", async () => {
      ok();
      await removeA();
      const action = await messageAction();

      fireEvent.click(action);
      fireEvent.click(action);

      await screen.findByText("Place A");
      expect(sent("POST")).toBe(1);
    });

    it("keeps one message when a second stop is removed, and it takes back the second stop only", async () => {
      // A server that remembers which stops are gone (the shared mock knows only Place A).
      const gone = new Set<string>();
      fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
        if (init?.method === "DELETE") {
          gone.add(String(url).split("/").pop() as string);
          return new Response(null, { status: 204 });
        }
        if (init?.method === "POST")
          gone.delete(JSON.parse(String(init.body)).placeId.slice(2));
        return json({ stops: stops.filter((item) => !gone.has(item.id)) });
      });
      await removeA();
      await screen.findAllByText("Place A removed.");

      await removeStop("Place B");
      await screen.findAllByText("Place B removed.");

      await waitFor(() =>
        expect(screen.queryByText("Place A removed.")).toBeNull()
      );
      const actions = screen
        .getAllByRole("button", { name: "Undo" })
        .filter((button) => button.closest("li"));
      expect(actions).toHaveLength(1);
      fireEvent.click(actions[0]);

      await screen.findByText("Place B");
      expect(screen.queryByText("Place A")).toBeNull();
    });
  });
});

// @covers US-E4-01 AC15 AC21
describe("moving a block of the timetable with the keyboard", () => {
  let restoreLayout: () => void;
  beforeEach(() => {
    restoreLayout = fakeTimetableLayout(days.map((day) => day.id));
  });
  afterEach(() => restoreLayout());

  const patches = () =>
    fetchMock.mock.calls.filter(([, init]) => init?.method === "PATCH");
  const blockIn = (day: string, name: RegExp) =>
    within(screen.getByRole("group", { name: day })).queryByRole("button", {
      name,
    });

  it("sends one request with the day and the time, shows the block there at once, and Undo puts it back with one request", async () => {
    const moved = stops.map((item) =>
      item.id === "C" ? { ...item, dayId: "d2", position: 2 } : item
    );
    let answer: (response: Response) => void = () => {};
    fetchMock.mockImplementation(async (_url: string, init?: RequestInit) =>
      init?.method === "PATCH" && patches().length === 1
        ? new Promise<Response>((resolve) => (answer = resolve))
        : json({ stops: init?.method === "PATCH" ? stops : moved })
    );
    render(<ItineraryEditor {...base} />);

    screen.getByRole("button", { name: /^Place C/ }).focus();
    await userEvent.keyboard(" ");
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    await userEvent.keyboard("{ArrowRight} ");

    // before the server answers
    expect(blockIn("Day 2", /^Place C, 11:00/)).toBeTruthy();
    expect(blockIn("Day 1", /^Place C/)).toBeNull();
    expect(patches()).toHaveLength(1);
    expect(patches()[0][0]).toBe("/api/trips/t1/stops/C");
    expect(JSON.parse(patches()[0][1].body)).toEqual({
      dayId: "d2",
      visitTime: "11:00",
    });

    await act(async () => answer(json({ stops: moved })));
    await waitFor(() =>
      expect(
        (
          screen.getAllByRole("button", {
            name: "Undo",
          })[0] as HTMLButtonElement
        ).disabled
      ).toBe(false)
    );

    await userEvent.click(screen.getAllByRole("button", { name: "Undo" })[0]);

    await waitFor(() => expect(patches()).toHaveLength(2));
    expect(JSON.parse(patches()[1][1].body)).toEqual({
      dayId: "d1",
      position: 3,
      visitTime: "11:00",
      durationMinutes: null,
    });
    await waitFor(() =>
      expect(blockIn("Day 1", /^Place C, 11:00/)).toBeTruthy()
    );
  });
});

// @covers US-E4-01 AC24
describe("ItineraryEditor: the layout buttons", () => {
  const hidden = (el: HTMLElement | null) => !!el?.closest("[inert]");
  const side = () => screen.getByRole("region", { name: "Find places" });
  const plan = () => screen.getByRole("region", { name: "Plan" });
  const layout = (name: string) => screen.getByRole("radio", { name });

  it("hide the plan with Map only and bring it back side by side", async () => {
    render(<ItineraryEditor {...base} />);
    expect(hidden(plan())).toBe(false);

    await userEvent.click(layout("Map only"));
    expect(hidden(plan())).toBe(true);
    expect(hidden(side())).toBe(false);

    await userEvent.click(layout("Plan and map side by side"));
    expect(hidden(plan())).toBe(false);
  });

  it("start side by side for who had chosen the removed Plan only", () => {
    localStorage.setItem("planner-layout", "plan-only");
    render(<ItineraryEditor {...base} />);

    expect(hidden(plan())).toBe(false);
    expect(hidden(side())).toBe(false);
    expect(
      layout("Plan and map side by side").getAttribute("aria-checked")
    ).toBe("true");
  });

  it("keep what was typed in the search while the layout changes", async () => {
    render(<ItineraryEditor {...base} />);
    await openSearch();
    await userEvent.type(screen.getByLabelText("Place"), "Lou");

    for (const name of [
      "Map below the plan",
      "Map only",
      "Plan and map side by side",
    ]) {
      await userEvent.click(layout(name));
    }

    expect((screen.getByLabelText("Place") as HTMLInputElement).value).toBe(
      "Lou"
    );
  });

  it("leave the vertical scroll to the page: no pane and no timetable has a box of its own", () => {
    render(<ItineraryEditor {...base} />);

    const boxes = [
      screen.getByRole("region", { name: "Timetable of the trip" }),
      plan(),
      side(),
      plan().parentElement as HTMLElement,
      side().parentElement as HTMLElement,
    ];
    for (const box of boxes) {
      expect(box.className).not.toMatch(
        /overflow-y-auto|overflow-auto|max-h-\[|h-\[80vh\]/
      );
    }
    expect(boxes[0].className).toContain("overflow-x-auto");
  });

  it("keep the chosen layout for the next visit", async () => {
    const first = render(<ItineraryEditor {...base} />);
    await userEvent.click(layout("Map only"));
    first.unmount();

    render(<ItineraryEditor {...base} />);

    await waitFor(() => expect(hidden(plan())).toBe(true));
    expect(hidden(side())).toBe(false);
  });
});

// @covers US-E4-01 AC27
it("numbers the pins of the selected day only, in the order of the timetable", async () => {
  render(<ItineraryEditor {...base} />);
  await openSearch();

  // Day 1: B at 09:00, C at 11:00, then A without a time; D is on Day 2; the Louvre is no stop
  expect(screen.getByTestId("map").dataset.numbers).toBe(
    "louvre=,p-A=3,p-B=1,p-C=2,p-D="
  );

  await chooseDay(2);
  expect(screen.getByTestId("map").dataset.numbers).toBe(
    "louvre=,p-A=,p-B=,p-C=,p-D=1"
  );
});
