"use client";

import { BookOpen } from "lucide-react";
import { useEffect, useState } from "react";

type Saved = { url: string; title: string; savedAt: number };

/** Pages saved on this device for offline reading (read from the service worker's index). */
export function SavedPages() {
  const [pages, setPages] = useState<Saved[] | null>(null);
  useEffect(() => {
    fetch("/__bc-saved-pages.json")
      .then((r) => (r.ok ? r.json() : {}))
      .then((index: Record<string, { title: string; savedAt: number }>) =>
        setPages(Object.entries(index).map(([url, v]) => ({ url, ...v })).sort((a, b) => b.savedAt - a.savedAt)),
      )
      .catch(() => setPages([]));
  }, []);
  if (!pages?.length) return null;
  return (
    <section className="w-full max-w-sm space-y-2 text-left">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-heading"><BookOpen aria-hidden className="size-4" /> Saved on this phone</h2>
      <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
        {pages.slice(0, 12).map((p) => (
          <li key={p.url}>
            <a href={p.url} className="block truncate px-4 py-3 text-sm font-medium hover:bg-accent">{p.title.replace(/ · BridgeConnect$/, "")}</a>
          </li>
        ))}
      </ul>
    </section>
  );
}
