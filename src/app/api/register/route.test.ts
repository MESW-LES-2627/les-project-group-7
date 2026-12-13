import { describe, it, expect, vi, beforeEach } from "vitest";
import { APIError } from "better-auth/api";

const { userFindMany, signUpEmail, consumeRegisterAttempt } = vi.hoisted(
  () => ({
    userFindMany: vi.fn(),
    signUpEmail: vi.fn(),
    consumeRegisterAttempt: vi.fn(),
  })
);

vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findMany: userFindMany } },
}));
vi.mock("@/lib/auth", () => ({ auth: { api: { signUpEmail } } }));
vi.mock("@/lib/register-rate-limit", () => ({ consumeRegisterAttempt }));

import { POST } from "./route";

const GOOD = { username: "Ana_99", email: "ana@x.pt", password: "password1" };

function call(
  body: unknown,
  headers: Record<string, string> = {
    "Content-Type": "application/json",
    Origin: "http://x",
  }
) {
  return POST(
    new Request("http://x/api/register", {
      method: "POST",
      headers,
      body: typeof body === "string" ? body : JSON.stringify(body),
    })
  );
}

function libraryAnswer(status: number, json: unknown, cookies: string[] = []) {
  const headers = new Headers();
  for (const c of cookies) headers.append("set-cookie", c);
  return new Response(JSON.stringify(json), { status, headers });
}

// @covers US-A1-01 AC1 AC2 AC3
describe("POST /api/register", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    delete process.env.BETTER_AUTH_URL;
    consumeRegisterAttempt.mockResolvedValue({ allowed: true });
    userFindMany.mockResolvedValue([]);
    signUpEmail.mockResolvedValue(
      libraryAnswer(200, { user: { id: "u1", email: "ana@x.pt" } }, [
        "session=abc; Path=/; HttpOnly",
      ])
    );
  });

  it("creates the account and returns the user with the session cookie (201)", async () => {
    const res = await call(GOOD);

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({
      user: { id: "u1", username: "Ana_99", email: "ana@x.pt" },
    });
    expect(res.headers.get("set-cookie")).toContain("session=abc");
    expect(signUpEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          name: "Ana_99",
          username: "Ana_99",
          email: "ana@x.pt",
          password: "password1",
        },
      })
    );
  });

  it("refuses a body that is not JSON with 415", async () => {
    const res = await call("x", { "Content-Type": "text/plain" });
    expect(res.status).toBe(415);
    expect(signUpEmail).not.toHaveBeenCalled();
  });

  it("refuses a request from another site with 403", async () => {
    const res = await call(GOOD, {
      "Content-Type": "application/json",
      Origin: "http://evil.example",
    });
    expect(res.status).toBe(403);
    expect(signUpEmail).not.toHaveBeenCalled();
  });

  it("checks the Origin against BETTER_AUTH_URL when it is set", async () => {
    process.env.BETTER_AUTH_URL = "https://app.example";
    const res = await call(GOOD); // Origin http://x is not the configured site
    expect(res.status).toBe(403);
  });

  it("answers 400 with one message per wrong field, and does not count the attempt", async () => {
    const res = await call({ username: "a", email: "nope", password: "1" });

    expect(res.status).toBe(400);
    const { errors } = await res.json();
    expect(Object.keys(errors).sort()).toEqual([
      "email",
      "password",
      "username",
    ]);
    expect(consumeRegisterAttempt).not.toHaveBeenCalled();
  });

  it("treats a body that is not valid JSON as empty fields (400)", async () => {
    const res = await call("{not json");
    expect(res.status).toBe(400);
    expect((await res.json()).errors.username).toBeDefined();
  });

  it("answers 429 with Retry-After when the address is over the limit", async () => {
    consumeRegisterAttempt.mockResolvedValue({
      allowed: false,
      retryAfterSeconds: 42,
    });

    const res = await call(GOOD);

    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("42");
    expect(userFindMany).not.toHaveBeenCalled();
  });

  it("answers 409 with both fields when the username and the e-mail are taken", async () => {
    userFindMany.mockResolvedValue([
      { username: "ana_99", email: "other@x.pt" },
      { username: "someone", email: "ana@x.pt" },
    ]);

    const res = await call(GOOD);

    expect(res.status).toBe(409);
    const { errors } = await res.json();
    expect(errors.username).toBeDefined();
    expect(errors.email).toBeDefined();
    expect(signUpEmail).not.toHaveBeenCalled();
  });

  it("maps a failure answer of the library to our field message", async () => {
    signUpEmail.mockResolvedValue(
      libraryAnswer(422, { code: "USERNAME_IS_ALREADY_TAKEN" })
    );

    const res = await call(GOOD);

    expect(res.status).toBe(409);
    expect((await res.json()).errors.username).toBeDefined();
  });

  it("maps an APIError thrown by the library the same way", async () => {
    signUpEmail.mockRejectedValue(
      new APIError("UNPROCESSABLE_ENTITY", { code: "INVALID_EMAIL" })
    );

    const res = await call(GOOD);

    expect(res.status).toBe(400);
    expect((await res.json()).errors.email).toBeDefined();
  });

  it("answers 500 for a library code we do not know", async () => {
    signUpEmail.mockResolvedValue(
      libraryAnswer(500, { code: "SOMETHING_NEW" })
    );

    const res = await call(GOOD);

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Registration failed" });
  });

  it("rethrows an error that is not an APIError", async () => {
    signUpEmail.mockRejectedValue(new Error("db down"));
    await expect(call(GOOD)).rejects.toThrow("db down");
  });
});
