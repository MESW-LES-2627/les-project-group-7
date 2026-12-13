import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { chooseOption } from "@/test-support/select";

/** Sets a TimePicker by the label of the field: "09:30" picks hour 09, then minute 30. */
export async function chooseTime(label: string, time: string) {
  const [hour, minute] = time.split(":");
  await chooseOption(`${label} hour`, hour);
  if (minute !== "00") await chooseOption(`${label} minute`, minute);
}

/** The time a TimePicker shows, as HH:mm. */
export function shownTime(label: string) {
  const hour = screen.getByRole("combobox", { name: `${label} hour` });
  const minute = screen.getByRole("combobox", { name: `${label} minute` });
  return `${hour.textContent}:${minute.textContent}`;
}

/** Leaves a time field: a stop's time is saved when the focus goes out of it. */
export async function leaveTimeField() {
  await userEvent.click(document.body);
}
