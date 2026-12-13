import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

/** Opens a dropdown of the app by its label and picks an option by its name. */
export async function chooseOption(label: string, option: string) {
  await userEvent.click(screen.getByRole("combobox", { name: label }));
  await userEvent.click(await screen.findByRole("option", { name: option }));
}
