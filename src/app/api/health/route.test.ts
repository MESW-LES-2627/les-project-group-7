import { describe, expect, it } from "vitest";
import { GET } from "./route";

describe("GET /api/health", () => {
  it("answers ok with the service name and the time of the answer", async () => {
    const before = Date.now();
    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.status).toBe("ok");
    expect(body.service).toBe("DeTourist Next.js Fullstack API");
    expect(Date.parse(body.timestamp)).toBeGreaterThanOrEqual(before);
  });
});
