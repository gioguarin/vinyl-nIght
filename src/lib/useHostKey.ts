"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

/**
 * Resolve the hostKey for a slug: `?key=` param wins (and is persisted),
 * otherwise fall back to localStorage from event creation.
 */
export function useHostKey(slug: string): string | null | undefined {
  const searchParams = useSearchParams();
  const urlKey = searchParams.get("key");
  // undefined = still resolving, null = definitively absent
  const [key, setKey] = useState<string | null | undefined>(urlKey ?? undefined);

  useEffect(() => {
    const storageKey = `vn:hostKey:${slug}`;
    if (urlKey) {
      localStorage.setItem(storageKey, urlKey);
      setKey(urlKey);
    } else {
      setKey(localStorage.getItem(storageKey));
    }
  }, [slug, urlKey]);

  return key;
}
