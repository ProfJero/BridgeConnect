import type { Occasion } from "@/lib/occasions";

/** Festive greeting card on the home page while an occasion is running. */
export function OccasionGreeting({ occasion, message }: { occasion: Occasion; message: string | null }) {
  return (
    <section
      aria-label={occasion.name}
      className="relative overflow-hidden rounded-2xl p-4 text-white shadow-md sm:p-5"
      style={{ background: "linear-gradient(120deg, var(--occ-1), var(--occ-3))" }}
    >
      <span aria-hidden className="absolute -top-8 -right-6 size-28 rounded-full opacity-30" style={{ background: "var(--occ-2)" }} />
      <span aria-hidden className="absolute -bottom-10 left-1/3 size-24 rounded-full opacity-20" style={{ background: "var(--occ-2)" }} />
      <p className="relative text-xs font-semibold tracking-wide uppercase opacity-90">{occasion.name}</p>
      <p className="relative mt-0.5 text-lg leading-snug font-extrabold text-balance sm:text-xl">{occasion.greeting}</p>
      {message ? <p className="relative mt-1 text-sm opacity-95">{message}</p> : null}
    </section>
  );
}
