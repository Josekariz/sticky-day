"use client";

import { useState } from "react";
import { CONTACT_EMAIL_MAX, CONTACT_MESSAGE_MAX, CONTACT_NAME_MAX } from "@/lib/core/contact";

type Status = "idle" | "sending" | "sent" | "error";

const fieldClass =
  "h-11 w-full rounded-xl border border-frame bg-bg px-3 text-sm outline-none placeholder:text-fg-soft focus:border-fg";

/** In-app feedback — same /api/contact path as the About “Say hi” note. */
export function FeedbackCard() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");

  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("sending");
    setError("");
    const form = new FormData(e.currentTarget);
    const res = await fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.get("name"),
        email: form.get("email"),
        message: form.get("message"),
        website: form.get("website"),
      }),
    }).catch(() => null);

    if (res?.ok) {
      setStatus("sent");
      return;
    }
    const data: { error?: unknown } | null = (await res?.json().catch(() => null)) ?? null;
    setError(typeof data?.error === "string" ? data.error : "Couldn’t send that. Try again in a moment.");
    setStatus("error");
  }

  return (
    <section
      id="feedback"
      className="flex scroll-mt-24 flex-col gap-4 rounded-2xl border border-frame bg-surface p-6"
    >
      <header className="flex flex-col gap-1">
        <h2 className="text-base font-semibold">Feedback</h2>
        <p className="text-sm text-fg-soft">Bug, idea, or just a wave — it lands in Joseph’s inbox.</p>
      </header>

      {status === "sent" ? (
        <p className="font-hand text-2xl text-fg">Got it. Thanks!</p>
      ) : (
        <form onSubmit={(e) => void send(e)} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold">Your name</span>
            <input
              name="name"
              required
              maxLength={CONTACT_NAME_MAX}
              placeholder="Name"
              className={fieldClass}
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold">Email</span>
            <input
              name="email"
              type="email"
              maxLength={CONTACT_EMAIL_MAX}
              placeholder="Optional, if you’d like a reply"
              className={fieldClass}
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold">Message</span>
            <textarea
              name="message"
              required
              rows={4}
              maxLength={CONTACT_MESSAGE_MAX}
              placeholder="What’s on your mind?"
              className="w-full resize-none rounded-xl border border-frame bg-bg px-3 py-2.5 text-sm outline-none placeholder:text-fg-soft focus:border-fg"
            />
          </label>
          <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
            <label htmlFor="settings-feedback-website">Website</label>
            <input id="settings-feedback-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
          </div>
          {status === "error" && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={status === "sending"}
            className="h-11 self-start rounded-xl bg-fg px-5 text-sm font-bold text-bg disabled:opacity-60"
          >
            {status === "sending" ? "Sending…" : "Send"}
          </button>
        </form>
      )}
    </section>
  );
}
