import type { ButtonHTMLAttributes, InputHTMLAttributes, TextareaHTMLAttributes } from "react";

function cx(...parts: (string | false | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

export function Button({
  className,
  variant = "primary",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" }) {
  return (
    <button
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed",
        variant === "primary" && "bg-amber text-wax hover:bg-ember",
        variant === "ghost" && "border border-seam text-cream hover:border-amber hover:text-amber",
        variant === "danger" && "border border-seam text-red-400 hover:border-red-400",
        className,
      )}
      {...props}
    />
  );
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cx(
        "w-full rounded-lg border border-seam bg-sleeve px-3 py-2 text-sm text-cream placeholder:text-fade/60 outline-none focus:border-amber",
        className,
      )}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cx(
        "w-full rounded-lg border border-seam bg-sleeve px-3 py-2 text-sm text-cream placeholder:text-fade/60 outline-none focus:border-amber",
        className,
      )}
      {...props}
    />
  );
}

export function Label({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-xs font-medium uppercase tracking-wide text-fade">
      {children}
    </label>
  );
}

export function Card({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cx("rounded-xl border border-seam bg-groove p-4", className)}>{children}</div>;
}

export function StatusBadge({ status }: { status: string }) {
  if (status === "live") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-signal/15 px-2.5 py-0.5 text-xs font-semibold text-signal">
        <span className="h-1.5 w-1.5 rounded-full bg-signal animate-live" /> LIVE
      </span>
    );
  }
  if (status === "ended") {
    return <span className="rounded-full bg-sleeve px-2.5 py-0.5 text-xs font-medium text-fade">Ended</span>;
  }
  return <span className="rounded-full bg-amber/15 px-2.5 py-0.5 text-xs font-medium text-amber">Upcoming</span>;
}
