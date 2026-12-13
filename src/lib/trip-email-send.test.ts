import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { sendMail, createTransport, createTestAccount, getTestMessageUrl } =
  vi.hoisted(() => ({
    sendMail: vi.fn(),
    createTransport: vi.fn(),
    createTestAccount: vi.fn(),
    getTestMessageUrl: vi.fn(),
  }));

vi.mock("nodemailer", () => ({
  default: { createTransport, createTestAccount, getTestMessageUrl },
}));

import { sendTripListEmail } from "./trip-email";

const input = {
  to: "ana@example.com",
  recipientName: "Ana",
  trips: [],
  siteUrl: "http://localhost:3000",
};

const MAIL_VARS = [
  "RESEND_API_KEY",
  "MAIL_HOST",
  "SMTP_HOST",
  "SMTP_SERVICE",
  "MAIL_USERNAME",
  "SMTP_USER",
  "MAIL_PASSWORD",
  "SMTP_PASS",
  "MAIL_PORT",
  "SMTP_PORT",
  "MAIL_ENCRYPTION",
] as const;

beforeEach(() => {
  for (const name of MAIL_VARS) vi.stubEnv(name, "");
  sendMail.mockReset().mockResolvedValue({});
  createTransport.mockReset().mockReturnValue({ sendMail });
  createTestAccount.mockReset().mockResolvedValue({
    user: "u",
    pass: "p",
    smtp: { host: "smtp.ethereal.email", port: 587, secure: false },
  });
  getTestMessageUrl.mockReset().mockReturnValue("https://ethereal.email/m/1");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("sendTripListEmail", () => {
  it("posts to Resend when RESEND_API_KEY is set", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_key");
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const result = await sendTripListEmail(input);

    expect(result).toEqual({ mode: "resend", previewUrl: null });
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.resend.com/emails");
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe(
      "Bearer re_key"
    );
  });

  it("throws with the provider status when Resend refuses", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_key");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
        text: async () => "domain not verified",
      })
    );

    await expect(sendTripListEmail(input)).rejects.toThrow(
      "Resend API error (403): domain not verified"
    );
  });

  it("sends through SMTP, and an empty MAIL_PORT means port 587", async () => {
    vi.stubEnv("MAIL_HOST", "smtp.example.com");
    vi.stubEnv("MAIL_USERNAME", "user");
    vi.stubEnv("MAIL_PASSWORD", "pass");

    const result = await sendTripListEmail(input);

    expect(result).toEqual({ mode: "smtp", previewUrl: null });
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: "smtp.example.com",
        port: 587,
        secure: false,
      })
    );
    expect(sendMail).toHaveBeenCalledOnce();
  });

  it("uses a secure connection on port 465", async () => {
    vi.stubEnv("MAIL_HOST", "smtp.example.com");
    vi.stubEnv("MAIL_USERNAME", "user");
    vi.stubEnv("MAIL_PASSWORD", "pass");
    vi.stubEnv("MAIL_PORT", "465");

    await sendTripListEmail(input);

    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ port: 465, secure: true })
    );
  });

  it("refuses to send in production without a transport", async () => {
    vi.stubEnv("NODE_ENV", "production");

    await expect(sendTripListEmail(input)).rejects.toThrow(
      "Email transport is not configured"
    );
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("uses an Ethereal test inbox outside production and returns the preview link", async () => {
    vi.stubEnv("NODE_ENV", "development");

    const result = await sendTripListEmail(input);

    expect(result).toEqual({
      mode: "ethereal",
      previewUrl: "https://ethereal.email/m/1",
    });
  });
});
