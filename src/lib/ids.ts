import { randomBytes } from "crypto";

/** Random URL-safe token used as the host's bearer key. */
export function generateHostKey(): string {
  return randomBytes(24).toString("base64url");
}

/** Turn a title into a URL slug; caller must handle uniqueness. */
export function slugify(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "") // strip diacritics
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "event";
}

/** Short random suffix for de-duplicating slugs. */
export function slugSuffix(): string {
  return randomBytes(3).toString("hex");
}
