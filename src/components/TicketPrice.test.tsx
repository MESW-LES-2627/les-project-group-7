/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import TicketPrice from "./TicketPrice";

afterEach(cleanup);

describe("TicketPrice: the charge tag of OpenStreetMap as the ticket price (US-S11-01)", () => {
  it("writes every price of the tag, as OpenStreetMap has it", () => {
    const { container } = render(
      <TicketPrice charge="8 EUR;4 EUR @ students" />
    );

    expect(container.textContent).toBe(
      "Ticket price: 8 EUR · 4 EUR (students)"
    );
  });

  it.each([null, undefined, "", "yes"])(
    "shows nothing when the charge tag is %j",
    (charge) => {
      const { container } = render(<TicketPrice charge={charge} />);

      expect(container.firstChild).toBeNull();
    }
  );
});
