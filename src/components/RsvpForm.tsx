"use client";

import { useState } from "react";
import { Button, Input } from "@/components/ui";

export function RsvpForm({ eventId, initialCount }: { eventId: string; initialCount: number }) {
  const [name, setName] = useState("");
  const [count, setCount] = useState(initialCount);
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setState("busy");
    try {
      const res = await fetch(`/api/events/${eventId}/rsvp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() }),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setCount(data.rsvpCount);
      setState("done");
    } catch {
      setState("error");
    }
  }

  return (
    <div>
      {state === "done" ? (
        <p className="text-sm text-signal">See you there, {name.trim()}! 🎶</p>
      ) : (
        <form onSubmit={submit} className="flex gap-2">
          <Input
            placeholder="Your name"
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
            aria-label="Your name"
          />
          <Button type="submit" disabled={state === "busy" || !name.trim()}>
            {state === "busy" ? "…" : "RSVP"}
          </Button>
        </form>
      )}
      {state === "error" && <p className="mt-2 text-xs text-red-400">Something went wrong — try again.</p>}
      <p className="mt-2 text-xs text-fade">
        {count === 0 ? "Be the first to RSVP" : `${count} ${count === 1 ? "person is" : "people are"} coming`}
      </p>
    </div>
  );
}
