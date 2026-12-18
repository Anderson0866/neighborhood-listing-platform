"use client";

import { useEffect, useState } from "react";

export default function FavoriteToggle({ id, title }: { id: string; title: string }) {
  const storageKey = "neighborhood-favorite:" + id;
  const [pressed, setPressed] = useState(false);
  useEffect(() => {
    try {
      // Restore the user's preference after hydration; storage may be disabled.
      const value = localStorage.getItem(storageKey) === "true";
      const frame = requestAnimationFrame(() => setPressed(value));
      return () => cancelAnimationFrame(frame);
    } catch { /* Session-only toggle remains usable. */ }
  }, [storageKey]);
  function toggle() {
    const next = !pressed;
    setPressed(next);
    try { localStorage.setItem(storageKey, String(next)); } catch { /* Session-only. */ }
  }
  return (
    <button type="button" aria-pressed={pressed} aria-label={`Save ${title} to favorites`}
      onClick={toggle}
      className="mt-4 block rounded-md border border-slate-400 px-3 py-2 text-sm font-medium text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2">
      <span aria-hidden="true">{pressed ? "♥ Saved" : "♡ Save favorite"}</span>
    </button>
  );
}
