// Export the in-app documents (src/content/documents.ts) to Markdown in docs/, so the repository and the app
// never disagree. Run: npm run docs:export
import { writeFileSync } from "node:fs";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const { DOCUMENTS } = await jiti.import("../src/content/documents.ts");
const FILES = { help: "user-guide.md", guidelines: "community-guidelines.md", privacy: "privacy-policy.md", terms: "terms-of-use.md" };

for (const [slug, doc] of Object.entries(DOCUMENTS)) {
  const lines = [`# ${doc.title}`, "", `> ${doc.summary}`, "", `_Last updated ${doc.updated}. Shown in the app at \`/${slug}\`; generated from \`src/content/documents.ts\` — edit there._`, ""];
  for (const s of doc.sections) {
    lines.push(`## ${s.heading}`, "");
    for (const p of s.paragraphs ?? []) lines.push(p, "");
    if (s.steps) lines.push(...s.steps.map((x, i) => `${i + 1}. ${x}`), "");
    if (s.bullets) lines.push(...s.bullets.map((x) => `- ${x}`), "");
  }
  writeFileSync(new URL(`../docs/${FILES[slug]}`, import.meta.url), lines.join("\n"));
  console.log(`docs/${FILES[slug]}`);
}
