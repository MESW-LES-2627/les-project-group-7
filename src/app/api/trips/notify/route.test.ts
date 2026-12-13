import { describe, it, expect, vi, beforeEach } from "vitest";

const { findMany, getSession, sendTripListEmail, consumeNotifyAttempt } =
  vi.hoisted(() => ({
    consumeNotifyAttempt: vi.fn(),
    findMany: vi.fn(),
    getSession: vi.fn(),
    sendTripListEmail: vi.fn(),
  }));

vi.mock("@/lib/notify-rate-limit", () => ({ consumeNotifyAttempt }));
vi.mock("@/lib/prisma", () => ({ prisma: { trip: { findMany } } }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("@/lib/trip-email", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/trip-email")>();
  return {
    ...actual,
    sendTripListEmail,
  };
});

import { POST } from "./route";
import { buildTripListEmailContent } from "@/lib/trip-email";

function callPost() {
  return POST(
    new Request("http://localhost:3000/api/trips/notify", {
      method: "POST",
      headers: { origin: "http://localhost:3000" },
    })
  );
}

beforeEach(() => {
  findMany.mockReset();
  getSession.mockReset();
  sendTripListEmail.mockReset();
  consumeNotifyAttempt.mockReset();
  consumeNotifyAttempt.mockResolvedValue({
    allowed: true,
    retryAfterSeconds: 1,
  });
  getSession.mockResolvedValue({
    user: { id: "u1", name: "Ana", email: "ana@example.com" },
  });
  sendTripListEmail.mockResolvedValue({ mode: "smtp", previewUrl: null });
});

describe("POST /api/trips/notify", () => {
  it("emails all trips of the logged-in user to their session email", async () => {
    const trips = [
      {
        id: "t1",
        name: "Spring in Paris",
        startDate: new Date("2026-12-01T00:00:00Z"),
        endDate: new Date("2026-12-03T00:00:00Z"),
        city: { name: "Paris", country: "France" },
        days: [{ id: "d1" }, { id: "d2" }, { id: "d3" }],
      },
    ];
    findMany.mockResolvedValue(trips);

    const res = await callPost();
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body).toEqual({
      ok: true,
      email: "ana@example.com",
      tripCount: 1,
      mode: "smtp",
      previewUrl: null,
    });

    expect(findMany).toHaveBeenCalledWith({
      where: { userId: "u1" },
      include: {
        city: { select: { name: true, country: true } },
        days: { select: { id: true } },
      },
      orderBy: { startDate: "desc" },
    });

    expect(sendTripListEmail).toHaveBeenCalledWith({
      to: "ana@example.com",
      recipientName: "Ana",
      trips,
      siteUrl: "http://localhost:3000",
    });
  });

  it("returns 401 when the user is not logged in", async () => {
    getSession.mockResolvedValue(null);

    const res = await callPost();
    expect(res.status).toBe(401);
    expect(findMany).not.toHaveBeenCalled();
    expect(sendTripListEmail).not.toHaveBeenCalled();
  });

  it("returns 400 when the logged-in user has no email", async () => {
    getSession.mockResolvedValue({
      user: { id: "u1", name: "Ana", email: "" },
    });

    const res = await callPost();
    expect(res.status).toBe(400);
    expect(findMany).not.toHaveBeenCalled();
    expect(sendTripListEmail).not.toHaveBeenCalled();
  });

  it("answers 429 with Retry-After and sends nothing when the user sent too many", async () => {
    consumeNotifyAttempt.mockResolvedValue({
      allowed: false,
      retryAfterSeconds: 120,
    });

    const res = await callPost();
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("120");
    expect(consumeNotifyAttempt).toHaveBeenCalledWith("u1");
    expect(findMany).not.toHaveBeenCalled();
    expect(sendTripListEmail).not.toHaveBeenCalled();
  });

  it("returns 500 when sending email fails", async () => {
    findMany.mockResolvedValue([]);
    sendTripListEmail.mockRejectedValue(new Error("SMTP down"));

    const res = await callPost();
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body).toEqual({ error: "Failed to send trip list e-mail" });
  });
});

describe("buildTripListEmailContent", () => {
  it("lists every trip with city, dates, and duration", () => {
    const content = buildTripListEmailContent(
      [
        {
          id: "t1",
          name: "Porto Escape",
          startDate: new Date("2026-12-01T00:00:00Z"),
          endDate: new Date("2026-12-03T00:00:00Z"),
          city: { name: "Porto", country: "Portugal" },
          days: [{ id: "d1" }, { id: "d2" }, { id: "d3" }],
        },
      ],
      "Ana",
      "http://localhost:3000"
    );

    expect(content.subject).toBe("LES — Your My Trips list (1 trip)");
    expect(content.text).toContain("Porto Escape");
    expect(content.text).toContain("Porto, Portugal");
    expect(content.text).toContain("1 Dec 2026 – 3 Dec 2026");
    expect(content.text).toContain("3 days");
    expect(content.html).toContain("Porto Escape");
    expect(content.html).toContain("Your My Trips Summary");
    expect(content.html).toContain("http://localhost:3000/trips/t1");
  });
});
