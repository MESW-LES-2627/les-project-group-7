import nodemailer from "nodemailer";
import { formatDateOnly } from "@/domain/trips/trip-days";
import {
  formatTripDateRange,
  formatTripDuration,
} from "@/domain/trips/trip-labels";

export interface TripEmailItem {
  id: string;
  name: string;
  startDate: Date;
  endDate: Date;
  city: {
    name: string;
    country: string;
  };
  days: { id: string }[];
}

export interface SendTripListEmailInput {
  to: string;
  recipientName?: string | null;
  trips: TripEmailItem[];
  siteUrl?: string;
}

export interface SendTripListEmailResult {
  mode: "resend" | "smtp" | "ethereal";
  previewUrl: string | null;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function buildFromHeader(address: string, name?: string | null): string {
  const cleanAddress = address.trim();
  const cleanName = name?.trim().replaceAll('"', "");
  if (!cleanName || cleanAddress.includes("<")) {
    return cleanAddress;
  }
  return `"${cleanName}" <${cleanAddress}>`;
}

/**
 * Formats the authenticated user's trips into plain-text and styled HTML email content.
 */
export function buildTripListEmailContent(
  trips: TripEmailItem[],
  recipientName?: string | null,
  siteUrl = process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
  recipientEmail?: string | null
): { subject: string; text: string; html: string } {
  const greetingName = recipientName?.trim() || "Traveler";
  const brandName = process.env.MAIL_FROM_NAME?.trim() || "LES";
  const normalizedSiteUrl = siteUrl.replace(/\/+$/, "");

  const subject =
    trips.length === 0
      ? `${brandName} — Your My Trips list`
      : `${brandName} — Your My Trips list (${trips.length} ${trips.length === 1 ? "trip" : "trips"})`;

  const lines = trips.map((trip, index) => {
    const startStr = formatDateOnly(trip.startDate);
    const endStr = formatDateOnly(trip.endDate);
    const range = formatTripDateRange(startStr, endStr);
    const duration = formatTripDuration(trip.days.length);
    return `${index + 1}. ${trip.name} — ${trip.city.name}, ${trip.city.country} (${range}, ${duration}) -> ${normalizedSiteUrl}/trips/${trip.id}`;
  });

  const text =
    trips.length === 0
      ? `Hi ${greetingName},\n\nEmail notifications are enabled for your My Trips list. You currently have no planned trips.\n\nPlan or view trips: ${normalizedSiteUrl}/trips\n`
      : `Hi ${greetingName},\n\nEmail notifications are enabled for your My Trips list. Here are all of your planned trips:\n\n${lines.join("\n")}\n\nOpen My trips: ${normalizedSiteUrl}/trips\n`;

  const tripCardsHtml =
    trips.length === 0
      ? `<tr>
          <td style="padding:24px;border:1px dashed #cbd5e1;border-radius:12px;background-color:#f8fafc;text-align:center;">
            <p style="margin:0 0 6px;font-size:16px;font-weight:600;color:#0f172a;">No trips planned yet</p>
            <p style="margin:0;font-size:14px;color:#64748b;">Start planning your first destination on My Trips and your itinerary will show up here.</p>
          </td>
        </tr>`
      : trips
          .map((trip, index) => {
            const startStr = formatDateOnly(trip.startDate);
            const endStr = formatDateOnly(trip.endDate);
            const range = formatTripDateRange(startStr, endStr);
            const duration = formatTripDuration(trip.days.length);
            const tripUrl = `${normalizedSiteUrl}/trips/${encodeURIComponent(trip.id)}`;
            const spacer =
              index < trips.length - 1
                ? `<tr><td style="height:12px;line-height:12px;font-size:0;">&nbsp;</td></tr>`
                : "";

            return `<tr>
                <td style="padding:18px 20px;border:1px solid #e2e8f0;border-radius:12px;background-color:#ffffff;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                    <tr>
                      <td style="vertical-align:top;">
                        <a href="${escapeHtml(tripUrl)}" style="font-size:17px;font-weight:700;color:#1e293b;text-decoration:none;display:inline-block;margin-bottom:6px;">
                          ${escapeHtml(trip.name)}
                        </a>
                        <p style="margin:0 0 10px;font-size:14px;color:#475569;">
                          &#128205; ${escapeHtml(trip.city.name)}, ${escapeHtml(trip.city.country)}
                        </p>
                        <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                          <tr>
                            <td style="font-size:13px;color:#64748b;padding-right:12px;">
                              &#128197; ${escapeHtml(range)}
                            </td>
                            <td style="background-color:#eef2ff;color:#4338ca;font-size:12px;font-weight:600;padding:3px 10px;border-radius:999px;">
                              ${escapeHtml(duration)}
                            </td>
                          </tr>
                        </table>
                      </td>
                      <td align="right" style="vertical-align:middle;padding-left:12px;white-space:nowrap;">
                        <a href="${escapeHtml(tripUrl)}" style="font-size:13px;font-weight:600;color:#4f46e5;text-decoration:none;">
                          View &rarr;
                        </a>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
              ${spacer}`;
          })
          .join("");

  const countLabel = `${trips.length} ${trips.length === 1 ? "Trip" : "Trips"}`;
  const footerEmailNote = recipientEmail
    ? `Sent to <strong style="color:#475569;">${escapeHtml(recipientEmail)}</strong> because you enabled trip notifications on My Trips.`
    : `Sent because you enabled trip notifications on My Trips.`;

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1.0" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f1f5f9;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
            <!-- Header -->
            <tr>
              <td style="background:linear-gradient(135deg,#4f46e5 0%,#3730a3 100%);background-color:#4f46e5;padding:28px 32px;color:#ffffff;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td>
                      <p style="margin:0 0 6px;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#c7d2fe;">
                        ${escapeHtml(brandName)} &middot; Trip Planner
                      </p>
                      <h1 style="margin:0;font-size:24px;font-weight:700;line-height:1.25;color:#ffffff;">
                        Your My Trips Summary
                      </h1>
                    </td>
                    <td align="right" style="vertical-align:middle;">
                      <span style="display:inline-block;background-color:rgba(255,255,255,0.18);border:1px solid rgba(255,255,255,0.3);color:#ffffff;font-size:12px;font-weight:700;padding:6px 12px;border-radius:999px;">
                        ${escapeHtml(countLabel)}
                      </span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Intro -->
            <tr>
              <td style="padding:28px 32px 16px;">
                <p style="margin:0 0 10px;font-size:16px;font-weight:600;color:#0f172a;">
                  Hi ${escapeHtml(greetingName)},
                </p>
                <p style="margin:0;font-size:14px;line-height:1.6;color:#475569;">
                  Email notifications are now active for your account. Here is a summary of all your planned trips:
                </p>
              </td>
            </tr>

            <!-- Trips list -->
            <tr>
              <td style="padding:8px 32px 24px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  ${tripCardsHtml}
                </table>
              </td>
            </tr>

            <!-- CTA -->
            <tr>
              <td align="center" style="padding:0 32px 32px;">
                <a href="${escapeHtml(normalizedSiteUrl)}/trips" style="display:inline-block;background-color:#4f46e5;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;padding:12px 24px;border-radius:10px;">
                  Open My Trips
                </a>
              </td>
            </tr>

            <!-- Footer -->
            <tr>
              <td style="padding:18px 32px;background-color:#f8fafc;border-top:1px solid #e2e8f0;">
                <p style="margin:0;font-size:12px;line-height:1.5;color:#64748b;text-align:center;">
                  ${footerEmailNote}
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, text, html };
}

/**
 * Sends the user's My Trips list to their email address using Resend, configured SMTP
 * (MAIL_* or SMTP_* env vars), or an Ethereal test inbox in local development.
 */
export async function sendTripListEmail(
  input: SendTripListEmailInput
): Promise<SendTripListEmailResult> {
  const { subject, text, html } = buildTripListEmailContent(
    input.trips,
    input.recipientName,
    input.siteUrl,
    input.to
  );

  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  const smtpHost =
    process.env.MAIL_HOST?.trim() || process.env.SMTP_HOST?.trim();
  const smtpService = process.env.SMTP_SERVICE?.trim();
  const smtpUser =
    process.env.MAIL_USERNAME?.trim() || process.env.SMTP_USER?.trim();
  const smtpPass =
    process.env.MAIL_PASSWORD?.trim() || process.env.SMTP_PASS?.trim();
  const rawFromAddress =
    process.env.MAIL_FROM_ADDRESS?.trim() ||
    process.env.SMTP_FROM?.trim() ||
    smtpUser ||
    "no-reply@detourist.local";
  const fromName = process.env.MAIL_FROM_NAME?.trim() || "LES";
  const fromAddress = buildFromHeader(rawFromAddress, fromName);

  if (resendApiKey) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [input.to],
        subject,
        text,
        html,
      }),
    });

    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`Resend API error (${response.status}): ${detail}`);
    }

    return { mode: "resend", previewUrl: null };
  }

  if ((smtpHost || smtpService) && smtpUser && smtpPass) {
    const port = Number(process.env.MAIL_PORT ?? process.env.SMTP_PORT ?? 587);
    const encryption = process.env.MAIL_ENCRYPTION?.trim().toLowerCase();
    const secure = encryption === "ssl" || port === 465;

    const transporter = nodemailer.createTransport({
      ...(smtpService ? { service: smtpService } : { host: smtpHost, port }),
      secure,
      auth: { user: smtpUser, pass: smtpPass },
    });

    await transporter.sendMail({
      from: fromAddress,
      to: input.to,
      subject,
      text,
      html,
    });

    return { mode: "smtp", previewUrl: null };
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "Email transport is not configured. Set MAIL_HOST, MAIL_USERNAME, MAIL_PASSWORD (or SMTP_*/RESEND_API_KEY)."
    );
  }

  const testAccount = await nodemailer.createTestAccount();
  const transporter = nodemailer.createTransport({
    host: testAccount.smtp.host,
    port: testAccount.smtp.port,
    secure: testAccount.smtp.secure,
    auth: {
      user: testAccount.user,
      pass: testAccount.pass,
    },
  });

  const info = await transporter.sendMail({
    from: fromAddress,
    to: input.to,
    subject,
    text,
    html,
  });

  const previewUrl = nodemailer.getTestMessageUrl(info) || null;
  if (previewUrl) {
    console.info(`[trips-email] Preview email for ${input.to}: ${previewUrl}`);
  }

  return { mode: "ethereal", previewUrl };
}
