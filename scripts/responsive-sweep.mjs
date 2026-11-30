// Responsive sweep: loads public, signed-in and admin pages at 9 widths (320–1440 px) against a running app with
// the demo seed, and reports sideways scrolling, off-screen elements, spilling text and content escaping cards.
// Usage: npm run test:responsive  (needs `next dev` or `next start` on :3000 and a reset local Supabase)
import fs from "node:fs";

import { chromium } from "playwright";
const BASE = process.env.SWEEP_BASE_URL ?? "http://localhost:3000";
const FF = process.argv[2] ?? "e0000000-0000-4000-8000-000000000001";
const WIDTHS = [320, 360, 375, 390, 414, 768, 1024, 1280, 1440];
const PUBLIC = ["/", "/explore", "/marketplace", "/marketplace/fresh-cassava", "/directory/kwamankese-fresh-farms", "/community", "/community/posts/5c08a8e0-5f25-45b6-9f84-6e9e9736efbb", "/jobs", "/events", "/rentals", "/rentals/two-bedroom-apartment-off-main-road", "/rides", "/search?q=farm", "/sign-in", "/sign-up", "/people/a0000000-0000-4000-8000-000000000005", "/emergency", "/offline"];
const PRIVATE = ["/profile", "/profile/edit", "/settings", "/dashboards", "/notifications", "/messages", "/cart", "/orders", "/apply/new", "/community/new", `/workspace/${FF}`, `/workspace/${FF}/products`, `/workspace/${FF}/orders`, `/workspace/${FF}/profile`, `/workspace/${FF}/analytics`, "/following"];
const ADMIN = ["/admin", "/admin/settings", "/admin/appearance", "/admin/verification", "/admin/users", "/admin/businesses", "/admin/audit-logs", "/admin/analytics", "/admin/riders"];

const CHECK = () => {
  const vw = document.documentElement.clientWidth;
  const issues = [];
  if (document.documentElement.scrollWidth > vw + 1) issues.push(`page scrolls sideways (${document.documentElement.scrollWidth} > ${vw})`);
  const describe = (el) => {
    const cls = (el.getAttribute("class") || "").split(/\s+/).slice(0, 4).join(".");
    const txt = (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40);
    return `${el.tagName.toLowerCase()}${cls ? "." + cls : ""} “${txt}”`;
  };
  const scrollable = (el) => { const s = getComputedStyle(el); return /(auto|scroll|hidden|clip)/.test(s.overflowX) || /(auto|scroll|hidden)/.test(s.overflow); };
  const seen = new Set();
  for (const el of document.querySelectorAll("main *, header *, nav *")) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const st = getComputedStyle(el);
    if (st.position === "fixed" || st.visibility === "hidden") continue;
    // escaping the viewport
    let clippedAncestor = false;
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { if (scrollable(p)) { clippedAncestor = true; break; } }
    if (!clippedAncestor && (r.right > vw + 1 || r.left < -1)) { const d = "off-screen: " + describe(el); if (!seen.has(d)) { seen.add(d); issues.push(d); } continue; }
    // text overflowing its own box (long words, no wrapping)
    if (el.children.length === 0 && el.scrollWidth > el.clientWidth + 2 && st.overflowX === "visible" && st.whiteSpace !== "nowrap" && st.display !== "inline" && el.clientWidth > 0) {
      const d = "text spills: " + describe(el); if (!seen.has(d)) { seen.add(d); issues.push(d); }
    }
  }
  // content escaping rounded cards
  for (const card of document.querySelectorAll("main [class*='rounded-2xl'], main [class*='rounded-xl'], main [data-slot='card']")) {
    if (scrollable(card)) continue;
    const cr = card.getBoundingClientRect();
    if (!cr.width) continue;
    for (const child of card.querySelectorAll("*")) {
      const r = child.getBoundingClientRect();
      if (!r.width || getComputedStyle(child).position === "absolute") continue;
      let clipped = false;
      for (let p = child.parentElement; p && p !== card; p = p.parentElement) if (scrollable(p)) { clipped = true; break; }
      if (!clipped && r.right > cr.right + 2) { const d = "outside card: " + describe(child); if (!seen.has(d)) { seen.add(d); issues.push(d); } break; }
    }
  }
  return issues.slice(0, 12);
};

async function login(ctx, email) {
  const p = await ctx.newPage();
  await p.goto(`${BASE}/sign-in`);
  await p.getByLabel("Email").fill(email);
  await p.getByLabel(/^Password/).fill("BridgeDemo#2026");
  await p.getByRole("button", { name: "Sign in" }).click();
  await p.waitForURL((u) => !u.pathname.startsWith("/sign-in"), { timeout: 60000 });
  await p.close();
}

(async () => {
  const b = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined });
  const report = [];
  const only = process.env.SWEEP_ONLY ? process.env.SWEEP_ONLY.split(",") : null;
  const run = async (allPaths, email) => {
    const paths = only ? allPaths.filter((p) => only.some((o) => p.startsWith(o))) : allPaths;
    if (!paths.length) return;
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    if (email) await login(ctx, email);
    const page = await ctx.newPage();
    for (const path of paths) {
      for (const w of WIDTHS) {
        await page.setViewportSize({ width: w, height: w < 768 ? 800 : 900 });
        try {
          await page.goto(BASE + path, { waitUntil: "load", timeout: 120000 });
          await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
          await page.waitForTimeout(300);
          const issues = await page.evaluate(CHECK);
          if (issues.length) report.push({ path, w, issues });
        } catch (e) { report.push({ path, w, issues: ["load error " + String(e).slice(0, 120)] }); }
      }
      process.stdout.write(".");
    }
    await ctx.close();
  };
  const out = process.argv[3] ?? "test-results/responsive.json";
  const save = () => fs.writeFileSync(out, JSON.stringify(report, null, 1));
  await run(PUBLIC, null); save();
  await run(PRIVATE, "business@demo.bridgeconnect.test"); save();
  await run(ADMIN, "owner@demo.bridgeconnect.test");
  await b.close();
  save();
  if (report.length) process.exitCode = 1;
  console.log("\nissues:", report.length);
})().catch((e) => { console.error(e); process.exit(1); });
