import Link from "next/link";

import type { PlatformDocument } from "@/content/documents";

const RELATED = [
  { href: "/help", label: "How to use BridgeConnect" },
  { href: "/guidelines", label: "Community guidelines" },
  { href: "/privacy", label: "Privacy policy" },
  { href: "/terms", label: "Terms of use" },
];

/** Renders a user-facing document (help, guidelines, privacy, terms) as readable text. */
export function DocumentView({ doc }: { doc: PlatformDocument }) {
  return (
    <article className="mx-auto max-w-2xl space-y-6 pb-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-extrabold tracking-tight text-heading sm:text-3xl">{doc.title}</h1>
        <p className="text-muted-foreground">{doc.summary}</p>
        <p className="text-xs text-muted-foreground">Last updated {doc.updated}</p>
      </header>
      <nav aria-label="On this page" className="rounded-2xl border bg-card p-4">
        <p className="mb-2 text-sm font-semibold">On this page</p>
        <ol className="grid gap-1 text-sm sm:grid-cols-2">
          {doc.sections.map((s, i) => (
            <li key={s.heading}><a href={`#s${i + 1}`} className="text-link hover:underline">{i + 1}. {s.heading}</a></li>
          ))}
        </ol>
      </nav>
      {doc.sections.map((s, i) => (
        <section key={s.heading} id={`s${i + 1}`} className="scroll-mt-20 space-y-2">
          <h2 className="text-lg font-bold text-heading">{s.heading}</h2>
          {s.paragraphs?.map((p) => <p key={p} className="leading-relaxed">{p}</p>)}
          {s.steps ? (
            <ol className="space-y-2">
              {s.steps.map((step, n) => (
                <li key={step} className="flex gap-3">
                  <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{n + 1}</span>
                  <span className="min-w-0 pt-0.5 leading-relaxed">{step}</span>
                </li>
              ))}
            </ol>
          ) : null}
          {s.bullets ? (
            <ul className="list-disc space-y-1.5 pl-5 leading-relaxed marker:text-price">
              {s.bullets.map((b) => <li key={b}>{b}</li>)}
            </ul>
          ) : null}
        </section>
      ))}
      <nav aria-label="Other documents" className="flex flex-wrap gap-2 border-t pt-4 text-sm">
        {RELATED.filter((r) => r.href !== `/${doc.slug}`).map((r) => (
          <Link key={r.href} href={r.href} className="rounded-full border bg-card px-3 py-1.5 font-medium hover:bg-accent">{r.label}</Link>
        ))}
      </nav>
    </article>
  );
}
