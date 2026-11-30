"use client";

import { X } from "lucide-react";
import { useEffect, useState } from "react";

import type { Effect } from "@/lib/occasions";

export const FX_COOKIE = "bc-fx";
const PLAY_MS = 9000;

/** Deterministic pseudo-random numbers so server and client agree. */
function seeded(i: number) {
  const x = Math.sin(i * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

const SHAPES: Record<Exclude<Effect, "none">, { glyph?: string; className: string; animation: string }> = {
  snow: { className: "rounded-full bg-white shadow-[0_0_4px_rgb(0_0_0/0.25)]", animation: "occ-fall" },
  confetti: { className: "rounded-[2px]", animation: "occ-fall" },
  hearts: { glyph: "♥", className: "", animation: "occ-rise" },
  stars: { glyph: "✦", className: "", animation: "occ-twinkle" },
  petals: { className: "rounded-[60%_10%]", animation: "occ-fall" },
  leaves: { className: "rounded-[80%_0]", animation: "occ-fall" },
};
const COLOURS = ["var(--occ-1)", "var(--occ-2)", "var(--occ-3)"];

/**
 * A short, light festive animation (snow for Christmas, confetti for Independence Day, hearts, stars…).
 * Plays for a few seconds once per visit, never with "reduce motion", and can be closed.
 * People can switch effects off in Settings → Appearance.
 */
export function OccasionEffects({ effect, occasionKey }: { effect: Effect; occasionKey: string }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (effect === "none") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const key = `bc-fx-played-${occasionKey}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // storage unavailable: still play once for this page view
    }
    const start = setTimeout(() => setShow(true), 400);
    const stop = setTimeout(() => setShow(false), PLAY_MS);
    return () => {
      clearTimeout(start);
      clearTimeout(stop);
    };
  }, [effect, occasionKey]);

  if (!show || effect === "none") return null;
  const shape = SHAPES[effect];
  const count = effect === "stars" ? 14 : 22;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[60] overflow-hidden">
      {Array.from({ length: count }, (_, i) => {
        const size = 6 + Math.round(seeded(i) * 10);
        const style: Record<string, string | undefined> = {
          left: `${Math.round(seeded(i + 1) * 100)}%`,
          top: effect === "stars" ? `${Math.round(seeded(i + 2) * 70) + 5}%` : "0",
          width: shape.glyph ? "auto" : `${size}px`,
          height: shape.glyph ? "auto" : `${effect === "confetti" ? size * 0.45 : size}px`,
          fontSize: shape.glyph ? `${size + 8}px` : undefined,
          color: COLOURS[i % 3],
          background: shape.glyph || effect === "snow" ? undefined : COLOURS[i % 3],
          animation: `${shape.animation} ${4 + seeded(i + 3) * 4}s ${seeded(i + 4) * 2.5}s ${effect === "stars" ? "infinite" : "1"} ease-in-out both`,
          "--drift": `${Math.round((seeded(i + 5) - 0.5) * 120)}px`,
          "--spin": `${Math.round(seeded(i + 6) * 720 - 360)}deg`,
        };
        return (
          <span key={i} className={`occ-particle absolute ${shape.className}`} style={style as React.CSSProperties}>
            {shape.glyph}
          </span>
        );
      })}
      <button
        type="button"
        onClick={() => setShow(false)}
        className="pointer-events-auto absolute right-3 bottom-28 flex size-9 items-center justify-center rounded-full bg-card/90 text-foreground shadow-md lg:bottom-6"
        aria-label="Stop the animation"
      >
        <X aria-hidden className="size-4" />
      </button>
    </div>
  );
}
