import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const { findUnique, findVisit, getSession } = vi.hoisted(() => ({
  findUnique: vi.fn(),
  findVisit: vi.fn(),
  getSession: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    place: { findUnique },
    visit: { findUnique: findVisit },
  },
}));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  useRouter: () => ({ refresh: vi.fn() }),
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
}));

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession,
    },
  },
}));

import PlacePage from "./page";
import NotFound from "./not-found";

interface MockPlaceOverrides {
  id?: string;
  name?: string;
  category?: string;
  address?: string;
  description?: string | null;
  priceLevel?: string | null;
  averageRating?: number | null;
  reviewCount?: number;
  city?: { name: string; country: string };
  reviews?: Array<Record<string, unknown>>;
  openingHours?: string | null;
  osmCharge?: string | null;
  latitude?: number;
  longitude?: number;
}

function mockPlace(overrides: MockPlaceOverrides = {}) {
  return {
    id: "p1",
    name: "Livraria Lello",
    category: "MONUMENT",
    address: "Rua das Carmelitas 144, Porto",
    description: "Neo-gothic bookshop.",
    priceLevel: "€",
    averageRating: 4.25,
    reviewCount: 2,
    openingHours: null,
    latitude: 41.1469,
    longitude: -8.6149,
    city: { name: "Porto", country: "Portugal" },
    reviews: [],
    ...overrides,
  };
}

function review(id: string, iso: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    rating: 4,
    priceLevel: "€",
    text: "Lovely.",
    createdAt: new Date(iso),
    user: { username: "ana", displayUsername: "Ana" },
    _count: { helpfulVotes: 0 },
    helpfulVotes: [],
    ...extra,
  };
}

async function renderPage(
  id = "p1",
  query: { [key: string]: string | string[] | undefined } = {}
): Promise<string> {
  const jsx = await PlacePage({
    params: Promise.resolve({ id }),
    searchParams: Promise.resolve(query),
  });

  return renderToStaticMarkup(jsx);
}

beforeEach(() => {
  findUnique.mockReset();
  findVisit.mockReset();
  getSession.mockReset();

  getSession.mockResolvedValue(null);
  findVisit.mockResolvedValue(null);
});

// @covers US-B4-01 AC1 AC3 AC4 AC5
describe("Place page details (AC1)", () => {
  it("shows name, type, address, description, rating, review count and price level", async () => {
    findUnique.mockResolvedValue(mockPlace());

    const html = await renderPage();

    expect(html).toContain("Livraria Lello");
    expect(html).toContain("Monument");
    expect(html).toContain("Rua das Carmelitas 144, Porto");
    expect(html).toContain("Neo-gothic bookshop.");
    expect(html).toContain("4.3");
    expect(html).toContain("2 reviews");
    expect(html).toContain("€");
  });

  it("shows Free for a fee=no place and Price unknown when there is no price", async () => {
    findUnique.mockResolvedValue(mockPlace({ priceLevel: "FREE" }));

    expect(await renderPage()).toContain("Free");

    findUnique.mockResolvedValue(mockPlace({ priceLevel: null }));

    expect(await renderPage()).toContain("Price unknown");
  });

  it("shows a placeholder when the place has no description", async () => {
    findUnique.mockResolvedValue(mockPlace({ description: null }));

    expect(await renderPage()).toContain("No description yet.");
  });

  it("asks the database for the id in the URL", async () => {
    findUnique.mockResolvedValue(mockPlace());

    await renderPage("abc");

    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "abc" } })
    );
  });
});

describe("Ticket price from OpenStreetMap (US-S11-01)", () => {
  it("shows the price of a place with a charge tag (AC1)", async () => {
    findUnique.mockResolvedValue(
      mockPlace({ osmCharge: "8 EUR;4 EUR @ students" })
    );

    const html = (await renderPage()).replaceAll("<!-- -->", "");

    expect(html).toContain("Ticket price: 8 EUR · 4 EUR (students)");
  });

  it.each([null, "FREE", "€€"])(
    "shows the ticket price instead of the price level %j",
    async (priceLevel) => {
      findUnique.mockResolvedValue(
        mockPlace({ osmCharge: "8 EUR", priceLevel })
      );

      const html = await renderPage();

      expect(html).toContain("Ticket price");
      expect(html).not.toMatch(/>(Price unknown|Free|€€)</);
    }
  );

  it.each([null, "", "yes"])(
    "shows no price for a place whose charge tag is %j (AC2)",
    async (osmCharge) => {
      findUnique.mockResolvedValue(mockPlace({ osmCharge, priceLevel: "€€" }));

      const html = await renderPage();

      expect(html).not.toContain("Ticket price");
      expect(html).toMatch(/>€€</);
    }
  );
});

describe("Unknown place (AC5)", () => {
  it("shows the not-found page when the id does not exist", async () => {
    findUnique.mockResolvedValue(null);

    await expect(renderPage("does-not-exist")).rejects.toThrow(
      "NEXT_NOT_FOUND"
    );
  });

  it("shows the not-found page for an id that is not a catalog id", async () => {
    findUnique.mockResolvedValue(null);

    await expect(renderPage("node-123")).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("renders the not-found component with back link", () => {
    const html = renderToStaticMarkup(<NotFound />);

    expect(html).toContain("Place not found");
    expect(html).toContain('href="/"');
  });
});

describe("Reviews of a place (AC3)", () => {
  it("lists reviews newest first with author, rating, price level and text", async () => {
    findUnique.mockResolvedValue(
      mockPlace({
        reviews: [
          review("old", "2026-01-01", {
            text: "Old one.",
            user: { username: "rui", displayUsername: null },
          }),
          review("new", "2026-05-01", {
            text: "New one.",
            rating: 5,
            priceLevel: "€€",
          }),
        ],
      })
    );

    const html = await renderPage();

    expect(html.indexOf("New one.")).toBeLessThan(html.indexOf("Old one."));
    expect(html).toContain("Ana");
    expect(html).toContain("rui");
    expect(html).toContain("€€");
    expect(html).toContain('aria-label="Rated 5 out of 5"');
  });

  it("leaves out the price badge and text of a review that has none", async () => {
    findUnique.mockResolvedValue(
      mockPlace({
        priceLevel: "€",
        reviews: [review("r1", "2026-01-01", { priceLevel: null, text: "" })],
      })
    );

    const html = await renderPage();

    expect(html).not.toContain("Price unknown");
    expect(html).toContain("Ana");
  });
});

describe("Place without reviews (AC4)", () => {
  it("says there are no reviews yet and offers to write the first one", async () => {
    findUnique.mockResolvedValue(
      mockPlace({ reviews: [], reviewCount: 0, averageRating: null })
    );

    const html = await renderPage();

    expect(html).toContain("No reviews yet");
    expect(html).toContain("Write the first review");
  });

  it("offers a normal write button when there are reviews", async () => {
    findUnique.mockResolvedValue(
      mockPlace({ reviews: [review("r1", "2026-01-01")] })
    );

    const html = await renderPage();

    expect(html).toContain("Write a review");
    expect(html).not.toContain("Write the first review");
  });
});

// @covers US-C2-01 AC4
describe("Review edit and delete controls (Task #41)", () => {
  it("shows Edit and Delete for the review owner", async () => {
    getSession.mockResolvedValue({
      user: { id: "user-1", name: "Ana" },
    });

    findUnique.mockResolvedValue(
      mockPlace({
        reviews: [
          review("r1", "2026-05-01", {
            userId: "user-1",
          }),
        ],
      })
    );

    const html = await renderPage();

    expect(html).toContain("Edit");
    expect(html).toContain("Delete");
  });

  it("hides Edit and Delete for another user's review", async () => {
    getSession.mockResolvedValue({
      user: { id: "user-1", name: "Ana" },
    });

    findUnique.mockResolvedValue(
      mockPlace({
        reviews: [
          review("r1", "2026-05-01", {
            userId: "user-2",
          }),
        ],
      })
    );

    const html = await renderPage();

    expect(html).not.toContain(">Edit</button>");
    expect(html).not.toContain(">Delete</button>");
  });

  it("hides Edit and Delete when the visitor is not logged in", async () => {
    findUnique.mockResolvedValue(
      mockPlace({
        reviews: [
          review("r1", "2026-05-01", {
            userId: "user-1",
          }),
        ],
      })
    );

    const html = await renderPage();

    expect(html).not.toContain(">Edit</button>");
    expect(html).not.toContain(">Delete</button>");
  });
});

describe("The review of the logged-in user comes first", () => {
  const reviews = () => [
    review("old", "2026-01-01", { text: "Oldest one.", userId: "u-old" }),
    review("mine", "2026-02-01", { text: "My own one.", userId: "user-1" }),
    review("new", "2026-05-01", { text: "Newest one.", userId: "u-new" }),
  ];

  it("shows the own review before the newer ones of other people", async () => {
    getSession.mockResolvedValue({ user: { id: "user-1", name: "Ana" } });
    findUnique.mockResolvedValue(mockPlace({ reviews: reviews() }));

    const html = await renderPage();

    expect(html.indexOf("My own one.")).toBeLessThan(
      html.indexOf("Newest one.")
    );
    expect(html.indexOf("Newest one.")).toBeLessThan(
      html.indexOf("Oldest one.")
    );
  });

  it("keeps newest first for a visitor who is not logged in", async () => {
    findUnique.mockResolvedValue(mockPlace({ reviews: reviews() }));

    const html = await renderPage();

    expect(html.indexOf("Newest one.")).toBeLessThan(
      html.indexOf("My own one.")
    );
    expect(html.indexOf("My own one.")).toBeLessThan(
      html.indexOf("Oldest one.")
    );
  });

  it("keeps newest first for a logged-in user who has no review of the place", async () => {
    getSession.mockResolvedValue({ user: { id: "someone-else", name: "Rui" } });
    findUnique.mockResolvedValue(mockPlace({ reviews: reviews() }));

    const html = await renderPage();

    expect(html.indexOf("Newest one.")).toBeLessThan(
      html.indexOf("My own one.")
    );
  });
});

describe("One review per person: no write button for who already wrote one (#187)", () => {
  it("hides Write a review when the logged-in user has a review here; Edit is the way to change it", async () => {
    getSession.mockResolvedValue({ user: { id: "user-1", name: "Ana" } });
    findUnique.mockResolvedValue(
      mockPlace({
        reviews: [
          review("r1", "2026-05-01", { userId: "user-1" }),
          review("r2", "2026-04-01", { userId: "user-2" }),
        ],
      })
    );

    const html = await renderPage();

    expect(html).not.toContain("Write a review");
    expect(html).toContain("Edit");
  });

  it("keeps Write a review for a logged-in user whose review is not here", async () => {
    getSession.mockResolvedValue({ user: { id: "user-1", name: "Ana" } });
    findUnique.mockResolvedValue(
      mockPlace({
        reviews: [review("r2", "2026-04-01", { userId: "user-2" })],
      })
    );

    expect(await renderPage()).toContain("Write a review");
  });
});

describe("Where the place is (#187)", () => {
  it("says the city once, then the country, when the address already ends with it", async () => {
    findUnique.mockResolvedValue(mockPlace());

    const html = await renderPage();

    expect(html).toContain("Rua das Carmelitas 144, Porto, Portugal");
    expect(html).not.toContain("Porto, Porto");
  });
});

describe("Reviews of a place, 10 per page (#187)", () => {
  /** 25 reviews, "Review 01" the newest. */
  const many = (extra: (i: number) => Record<string, unknown> = () => ({})) =>
    Array.from({ length: 25 }, (_, i) =>
      review(`r${i}`, `2026-01-${String(28 - i).padStart(2, "0")}`, {
        text: `Review ${String(i + 1).padStart(2, "0")}`,
        userId: `user-${i}`,
        ...extra(i),
      })
    );
  const shown = (html: string) => html.match(/Review \d\d/g);

  it("shows the first 10 and links to the next page, at the reviews", async () => {
    findUnique.mockResolvedValue(mockPlace({ reviews: many() }));

    const html = await renderPage();

    expect(shown(html)).toHaveLength(10);
    expect(shown(html)![0]).toBe("Review 01");
    expect(html).toContain("Showing 1 to 10 of 25 reviews");
    expect(html).toContain("Page 1 of 3");
    expect(html).toMatch(/href="\/places\/p1\?page=2#reviews"[^>]*>Next/);
    expect(html).toContain('id="reviews"');
  });

  it("shows the reviews of the page of the address", async () => {
    findUnique.mockResolvedValue(mockPlace({ reviews: many() }));

    const html = await renderPage("p1", { page: "3" });

    expect(shown(html)).toEqual([
      "Review 21",
      "Review 22",
      "Review 23",
      "Review 24",
      "Review 25",
    ]);
    expect(html).toContain("Showing 21 to 25 of 25 reviews");
    expect(html).toMatch(/href="\/places\/p1\?page=2#reviews"[^>]*>.*Previous/);
  });

  it("links page 1 without a page number", async () => {
    findUnique.mockResolvedValue(mockPlace({ reviews: many() }));

    const html = await renderPage("p1", { page: "2" });

    expect(html).toMatch(/href="\/places\/p1#reviews"[^>]*>.*Previous/);
  });

  it("keeps the person's own review first, on page 1", async () => {
    getSession.mockResolvedValue({ user: { id: "user-20", name: "Ana" } });
    findUnique.mockResolvedValue(mockPlace({ reviews: many() }));

    const html = await renderPage();

    expect(shown(html)![0]).toBe("Review 21");
  });

  it("goes to the last page for a page that does not exist, like after deleting the last review", async () => {
    findUnique.mockResolvedValue(mockPlace({ reviews: many() }));

    const html = await renderPage("p1", { page: "9" });

    expect(html).toContain("Page 3 of 3");
  });

  it("shows no page controls with 10 reviews or fewer", async () => {
    findUnique.mockResolvedValue(mockPlace({ reviews: many().slice(0, 10) }));

    const html = await renderPage();

    expect(shown(html)).toHaveLength(10);
    expect(html).not.toContain("Showing");
  });
});

describe("Reviews of a place, filtered by stars (#187)", () => {
  /** 6 reviews: three of 5 stars, two of 4 and one of 1, "Stars N" in their text. */
  const mixed = () =>
    [5, 4, 5, 1, 5, 4].map((rating, i) =>
      review(`r${i}`, `2026-01-${String(20 - i).padStart(2, "0")}`, {
        rating,
        text: `Stars ${rating} number ${i}`,
        userId: `user-${i}`,
      })
    );
  const texts = (html: string) => html.match(/Stars \d number \d/g) ?? [];
  /** The opening tag of the link to an address, whatever the order of its attributes. */
  const linkTo = (html: string, href: string) =>
    html.match(/<a [^>]*>/g)?.find((tag) => tag.includes(`href="${href}"`)) ??
    "";

  it("draws the reviews by stars as five bars, a picture and not links", async () => {
    findUnique.mockResolvedValue(mockPlace({ reviews: mixed() }));

    const html = await renderPage();

    expect(texts(html)).toHaveLength(6);
    expect(html).toContain('aria-label="Reviews by stars"');
    for (const label of [
      "5 stars: 3 reviews",
      "4 stars: 2 reviews",
      "2 stars: 0 reviews",
      "1 star: 1 review",
    ]) {
      expect(html).toContain(`role="img" aria-label="${label}"`);
    }
    expect(html).not.toMatch(/<a [^>]*aria-label="\d stars?:/);
  });

  it("draws each bar against the rating with the most reviews", async () => {
    findUnique.mockResolvedValue(mockPlace({ reviews: mixed() }));

    const html = await renderPage();

    expect(html).toMatch(/aria-label="5 stars: 3 reviews"[\s\S]*?width:100%/);
    expect(html).toMatch(/aria-label="4 stars: 2 reviews"[\s\S]*?width:67%/);
  });

  it("filters with a row of buttons apart from the bars: all reviews and each rating that has reviews", async () => {
    findUnique.mockResolvedValue(mockPlace({ reviews: mixed() }));

    const html = await renderPage();

    expect(html).toContain('aria-label="Filter by stars"');
    expect(html).toMatch(
      /href="\/places\/p1#reviews"[^>]*>All reviews<span[^>]*>6</
    );
    expect(html).toMatch(
      /href="\/places\/p1\?stars=5#reviews"[^>]*>5 ★<span[^>]*>3</
    );
    expect(html).not.toContain("?stars=2");
    expect(html.indexOf("Reviews by stars")).toBeLessThan(
      html.indexOf("Filter by stars")
    );
  });

  it("shows only the reviews of the chosen rating", async () => {
    findUnique.mockResolvedValue(mockPlace({ reviews: mixed() }));

    const html = await renderPage("p1", { stars: "4" });

    expect(texts(html)).toEqual(["Stars 4 number 1", "Stars 4 number 5"]);
    expect(html).toMatch(
      /<a aria-current="page"[^>]*href="\/places\/p1\?stars=4#reviews"/
    );
  });

  it("keeps the rating in the links of the pages, and counts only its reviews", async () => {
    const fives = Array.from({ length: 14 }, (_, i) =>
      review(`f${i}`, `2026-01-${String(28 - i).padStart(2, "0")}`, {
        rating: 5,
        userId: `u${i}`,
      })
    );
    findUnique.mockResolvedValue(
      mockPlace({ reviews: [...fives, ...mixed()] })
    );

    const html = await renderPage("p1", { stars: "5" });

    expect(html).toContain("Showing 1 to 10 of 17 reviews");
    expect(html).toMatch(
      /href="\/places\/p1\?stars=5&amp;page=2#reviews"[^>]*>Next/
    );
  });

  it("shows all reviews for a rating of the address that has none", async () => {
    findUnique.mockResolvedValue(mockPlace({ reviews: mixed() }));

    const html = await renderPage("p1", { stars: "2" });

    expect(texts(html)).toHaveLength(6);
  });

  it("shows the bars also when every review has the same rating, the others at 0", async () => {
    findUnique.mockResolvedValue(
      mockPlace({
        reviews: [review("a", "2026-01-02"), review("b", "2026-01-01")],
      })
    );

    const html = await renderPage();

    expect(html).toContain('aria-label="4 stars: 2 reviews"');
    expect(html).toContain('aria-label="5 stars: 0 reviews"');
    // a single rating has nothing to filter
    expect(html).not.toContain("Filter by stars");
  });

  it("shows no bars for a place without reviews", async () => {
    findUnique.mockResolvedValue(mockPlace({ reviews: [], reviewCount: 0 }));

    expect(await renderPage()).not.toContain("Reviews by stars");
  });

  it("keeps the person's own review first when it has the chosen rating", async () => {
    getSession.mockResolvedValue({ user: { id: "user-4", name: "Ana" } });
    findUnique.mockResolvedValue(mockPlace({ reviews: mixed() }));

    const html = await renderPage("p1", { stars: "5" });

    expect(texts(html)[0]).toBe("Stars 5 number 4");
  });
});

describe("Review text on a wide screen (#187)", () => {
  it("wraps the text of a review at a reading width, while the page fills the screen", async () => {
    findUnique.mockResolvedValue(
      mockPlace({ reviews: [review("r1", "2026-01-01", { text: "Lovely." })] })
    );

    const html = await renderPage();

    expect(html).toMatch(/<p class="[^"]*max-w-prose[^"]*">Lovely\.<\/p>/);
  });
});

describe("Opening hours beside the place (#187)", () => {
  it("lists one row per rule in a box of its own", async () => {
    findUnique.mockResolvedValue(
      mockPlace({ openingHours: "Mo-Fr 09:00-18:00; Su off" })
    );

    const html = await renderPage();

    expect(html).toMatch(/<aside[^>]*aria-labelledby="hours-heading"/);
    expect(html).toContain("<dt");
    expect(html).toMatch(
      /Monday–Friday<\/dt><dd[^>]*><span[^>]*>09:00–18:00<\/span><\/dd>/
    );
    expect(html).toMatch(
      /Sunday<\/dt><dd[^>]*><span[^>]*>Closed<\/span><\/dd>/
    );
  });

  it("puts two opening times of a day one above the other, with no comma", async () => {
    findUnique.mockResolvedValue(
      mockPlace({ openingHours: "Mo-Fr 09:00-12:30,14:00-17:30" })
    );

    const html = await renderPage();

    expect(html).toMatch(
      /<dd[^>]*><span class="block[^"]*">09:00–12:30<\/span><span class="block[^"]*">14:00–17:30<\/span><\/dd>/
    );
    expect(html).not.toContain("12:30,");
  });

  it("says the hours are unknown when OpenStreetMap has none", async () => {
    findUnique.mockResolvedValue(mockPlace());

    const html = await renderPage();

    expect(html).toMatch(/<aside[^>]*aria-labelledby="hours-heading"/);
    expect(html).toContain("Hours unknown");
  });

  it("shows the rules it cannot read under their own heading, as listed on OpenStreetMap", async () => {
    findUnique.mockResolvedValue(
      mockPlace({
        openingHours: "Mo-Fr 09:00-18:00; sunrise-sunset",
      })
    );

    const html = await renderPage();

    expect(html).toMatch(/Monday–Friday<\/dt>/);
    expect(html).toContain("As listed on OpenStreetMap:");
    expect(html).toMatch(/<li[^>]*>sunrise-sunset<\/li>/);
    expect(html.indexOf("Monday–Friday")).toBeLessThan(
      html.indexOf("As listed on OpenStreetMap:")
    );
  });

  it("has no such heading when every rule is read", async () => {
    findUnique.mockResolvedValue(
      mockPlace({ openingHours: "Mo-Fr 09:00-18:00" })
    );

    expect(await renderPage()).not.toContain("As listed on OpenStreetMap");
  });

  it("shows the comment of a rule under its hours, like the Carnavalet Museum", async () => {
    findUnique.mockResolvedValue(
      mockPlace({ openingHours: 'Tu-Su 10:00-18:00 "Final admission 17:15"' })
    );

    const html = await renderPage();

    expect(html).toMatch(
      /<dd[^>]*><span[^>]*>10:00–18:00<\/span><span class="[^"]*text-xs[^"]*">Final admission 17:15<\/span><\/dd>/
    );
    expect(html).not.toContain("As listed on OpenStreetMap");
  });

  it("puts a season with several rows under its own heading", async () => {
    findUnique.mockResolvedValue(
      mockPlace({
        openingHours: "May-Aug: Mo-Fr 08:00-20:30; May-Aug: Sa,Su 09:00-20:30",
      })
    );

    const html = await renderPage();

    expect(html).toMatch(/<h3[^>]*>May to August<\/h3>/);
    expect(html).toMatch(/Monday–Friday<\/dt>/);
  });

  it("says the hours are unknown when there are only notes, and still lists them, like the Federal Chancellery", async () => {
    findUnique.mockResolvedValue(
      mockPlace({ openingHours: '"Nur mit Termin"' })
    );

    const html = await renderPage();

    expect(html).toContain("Hours unknown");
    expect(html).toContain("As listed on OpenStreetMap:");
    expect(html).toMatch(/<li[^>]*>Nur mit Termin<\/li>/);
  });

  it("separates each period with a line, Easter and the dates under their own heading, like the Tesouro-Museu da Sé", async () => {
    findUnique.mockResolvedValue(
      mockPlace({
        openingHours:
          "Apr-Oct 09:00-18:30; Nov-Mar 09:00-17:30; easter off; Dec 25 off",
      })
    );

    const html = await renderPage();
    const groups = html.match(/<div class="[^"]*hours-group[^"]*">/g) ?? [];

    expect(groups).toHaveLength(3);
    expect(groups.slice(1).every((g) => g.includes("border-t"))).toBe(true);
    expect(groups[0]).not.toContain("border-t");
    expect(html).toMatch(
      /<h3[^>]*uppercase[^>]*>Holidays and exceptions<\/h3>/
    );
  });
});

describe("Where the place is on a map (#187)", () => {
  it("shows a small map of the place and a link to open it on OpenStreetMap", async () => {
    findUnique.mockResolvedValue(
      mockPlace({ latitude: 41.1414, longitude: -8.6156 })
    );

    const html = await renderPage();

    expect(html).toContain('aria-label="Map of Livraria Lello"');
    expect(html).toContain(
      'href="https://www.openstreetmap.org/?mlat=41.1414&amp;mlon=-8.6156#map=17/41.1414/-8.6156"'
    );
    expect(html).toMatch(/target="_blank"[^>]*>.*Open in OpenStreetMap/);
  });
});

describe("Most helpful review sorting (Task #209)", () => {
  const reviews = () => [
    review("r1", "2026-01-01", {
      text: "Old review with most votes",
      userId: "user-1",
      _count: { helpfulVotes: 5 },
    }),
    review("r2", "2026-05-01", {
      text: "Newest review with no votes",
      userId: "user-2",
      _count: { helpfulVotes: 0 },
    }),
    review("r3", "2026-03-01", {
      text: "Review with two votes",
      userId: "user-3",
      _count: { helpfulVotes: 2 },
    }),
  ];

  it("orders reviews by helpful votes descending", async () => {
    findUnique.mockResolvedValue(mockPlace({ reviews: reviews() }));

    const html = await renderPage("p1", { sort: "most_helpful" });

    expect(html.indexOf("Old review with most votes")).toBeLessThan(
      html.indexOf("Review with two votes")
    );
    expect(html.indexOf("Review with two votes")).toBeLessThan(
      html.indexOf("Newest review with no votes")
    );
  });

  it("keeps the own review first also when sorting by most helpful", async () => {
    getSession.mockResolvedValue({ user: { id: "user-2", username: "ana" } });
    findVisit.mockResolvedValue(null);
    findUnique.mockResolvedValue(mockPlace({ reviews: reviews() }));

    const html = await renderPage("p1", { sort: "most_helpful" });

    expect(html.indexOf("Newest review with no votes")).toBeLessThan(
      html.indexOf("Old review with most votes")
    );
  });

  it("keeps newest ordering when most helpful is not selected", async () => {
    findUnique.mockResolvedValue(mockPlace({ reviews: reviews() }));

    const html = await renderPage();

    expect(html.indexOf("Newest review with no votes")).toBeLessThan(
      html.indexOf("Review with two votes")
    );
  });

  it("preserves most helpful sorting when filtering by stars", async () => {
    findUnique.mockResolvedValue(
      mockPlace({
        reviews: [
          ...reviews(),
          review("r4", "2026-04-01", {
            rating: 5,
            text: "Five star review",
            _count: { helpfulVotes: 3 },
          }),
        ],
      })
    );

    const html = await renderPage("p1", {
      sort: "most_helpful",
      stars: "5",
    });

    expect(html).toContain("Five star review");
    expect(html).not.toContain("Old review with most votes");
    expect(html).toContain("sort=most_helpful");
  });
});
