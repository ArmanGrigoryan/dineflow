"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Re-fetches the server components every few seconds (documented polling fallback; no WebSockets needed). */
export function AutoRefresh({ seconds = 8, enabled = true }: { seconds?: number; enabled?: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds, enabled]);
  return null;
}
