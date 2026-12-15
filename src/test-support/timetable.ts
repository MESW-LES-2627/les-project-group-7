import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

/** Opens the popover of a stop (a stop is a block of the timetable, its controls are in its popover). */
export async function openStop(placeName: string) {
  const block = screen.getByRole("button", {
    name: new RegExp(`^${placeName}(,|$)`),
  });
  if (block.getAttribute("aria-expanded") !== "true")
    await userEvent.click(block);
}
