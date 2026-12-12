"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

interface TripNotificationToggleProps {
  userId: string;
  userEmail?: string | null;
}

interface NotifyResponse {
  ok?: boolean;
  email?: string;
  tripCount?: number;
  mode?: "resend" | "smtp" | "ethereal";
  previewUrl?: string | null;
  error?: string;
}

const STORAGE_PREFIX = "trip-notifications-enabled:";

/**
 * Notification toggle rendered at the bottom of the My trips list.
 * Enabling it immediately emails all of the user's trips to their logged-in e-mail address.
 */
export default function TripNotificationToggle({
  userId,
  userEmail,
}: TripNotificationToggleProps) {
  const [enabled, setEnabled] = useState(false);
  const [sending, setSending] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const storageKey = `${STORAGE_PREFIX}${userId}`;

  useEffect(() => {
    try {
      setEnabled(localStorage.getItem(storageKey) === "true");
    } catch {
      // Ignore storage access errors in private browsing modes.
    }
  }, [storageKey]);

  async function handleToggle() {
    if (sending) return;

    setError(null);
    setPreviewUrl(null);

    if (enabled) {
      setEnabled(false);
      setStatusMessage("Email notifications disabled.");
      try {
        localStorage.removeItem(storageKey);
      } catch {
        // Ignore storage errors.
      }
      return;
    }

    setSending(true);
    setStatusMessage(
      userEmail
        ? `Sending your trip list to ${userEmail}…`
        : "Sending your trip list…"
    );

    try {
      const response = await fetch("/api/trips/notify", { method: "POST" });
      const data = (await response.json().catch(() => ({}))) as NotifyResponse;

      if (!response.ok) {
        throw new Error(data.error || "Failed to send trip list e-mail");
      }

      setEnabled(true);
      try {
        localStorage.setItem(storageKey, "true");
      } catch {
        // Ignore storage errors.
      }

      const targetEmail = data.email ?? userEmail ?? "your email";
      setStatusMessage(
        `Email notifications enabled. Sent your trip list to ${targetEmail}.`
      );
      setPreviewUrl(data.previewUrl ?? null);
    } catch (err) {
      setEnabled(false);
      setStatusMessage(null);
      setError(
        err instanceof Error ? err.message : "Failed to send trip list e-mail"
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mt-8 flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-900">
          Trip email notifications
        </p>
        <p className="text-xs text-slate-600">
          {enabled
            ? `Enabled for ${userEmail ?? "your account"}.`
            : `Enable to email your entire My trips list to ${userEmail ?? "your logged-in email"}.`}
        </p>
        {statusMessage && (
          <p className="mt-1 text-xs text-emerald-700" role="status">
            {statusMessage}
            {previewUrl && (
              <>
                {" "}
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium underline"
                >
                  View email preview
                </a>
              </>
            )}
          </p>
        )}
        {error && (
          <p className="mt-1 text-xs text-red-600" role="alert">
            {error}
          </p>
        )}
      </div>

      <Button
        type="button"
        variant={enabled ? "default" : "outline"}
        size="icon"
        onClick={handleToggle}
        disabled={sending}
        aria-pressed={enabled}
        aria-label={
          enabled
            ? "Disable trip email notifications"
            : "Enable trip email notifications"
        }
        title={
          enabled
            ? "Notifications enabled — click to disable"
            : "Enable notifications and email my trips"
        }
        className="shrink-0 self-start sm:self-center"
      >
        {sending ? (
          <Loader2 className="animate-spin" aria-hidden="true" />
        ) : enabled ? (
          <Bell aria-hidden="true" />
        ) : (
          <BellOff aria-hidden="true" />
        )}
      </Button>
    </div>
  );
}
