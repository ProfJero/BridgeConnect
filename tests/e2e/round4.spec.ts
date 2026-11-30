import { expect, test } from "@playwright/test";

import { signIn, signOut, unique } from "./helpers";

test("passwords can be shown while typing", async ({ page }) => {
  await page.goto("/sign-in");
  const field = page.getByLabel(/^Password/);
  await field.fill("mango tree 24");
  await expect(field).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(field).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide password" }).click();
  await expect(field).toHaveAttribute("type", "password");
});

test("sign-up accepts a simple 8-character password and rejects a common one", async ({ page }) => {
  await page.goto("/sign-up");
  const field = page.getByLabel(/^Password/);
  await field.fill("12345678");
  await field.blur();
  await expect(page.getByText(/too easy to guess/)).toBeVisible();
  await field.fill("mango tree");
  await field.blur();
  await expect(page.getByText(/too easy to guess|at least 8/)).toHaveCount(0);
});

test("a complete business application is approved automatically", async ({ page }) => {
  const name = unique("Ama Kenkey Joint");
  await signIn(page, "resident@demo.bridgeconnect.test", "/apply/new");
  await page.getByLabel("Type").selectOption("business");
  await page.getByLabel("Sector").selectOption({ index: 1 });
  await page.getByLabel("Official name").fill(name);
  await page.getByLabel("What do you do?").fill("We cook fresh kenkey, fried fish and pepper every morning for workers, students and families in Kwamankese.");
  await page.getByLabel("Community").selectOption({ label: "Kwamankese" });
  await page.getByLabel("Address or landmark").fill("Opposite the lorry station");
  await page.locator("#contactPhone").fill("+233 24 555 0202");
  await page.getByLabel("Email").fill("kenkey@example.com");
  await page.locator("#location-paste").fill("5.21, -1.23");
  await page.locator("#location-paste").press("Enter");
  await page.getByRole("button", { name: "Submit application" }).click();
  await expect(page).toHaveURL(/\/workspace\/[0-9a-f-]{36}/, { timeout: 30_000 });
  await expect(page.getByRole("heading", { name })).toBeVisible();
});

test("a thin application is held with a score and tips", async ({ page }) => {
  await signIn(page, "capecoast@demo.bridgeconnect.test", "/apply/new");
  await page.getByLabel("Type").selectOption("health_facility");
  await page.getByLabel("Sector").selectOption({ index: 1 });
  await page.getByLabel("Official name").fill(unique("Village Herbal Clinic"));
  await page.getByLabel("What do you do?").fill("Herbal consultations for the community.");
  await page.getByLabel("Community").selectOption({ label: "Kwamankese" });
  await page.locator("#contactPhone").fill("+233 24 555 0303");
  await page.getByRole("button", { name: "Submit application" }).click();
  await expect(page).toHaveURL(/\/apply\/[0-9a-f-]{36}$/, { timeout: 30_000 });
  await expect(page.getByRole("heading", { name: /Waiting for a quick check/ })).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Application score" })).toBeVisible();
});

test("people can follow each other and see the counts", async ({ page }) => {
  await signIn(page, "resident@demo.bridgeconnect.test", "/people/a0000000-0000-4000-8000-000000000005");
  const follow = page.getByRole("button", { name: /^(Follow|Unfollow) / });
  if ((await follow.getAttribute("aria-pressed")) !== "true") await follow.click();
  await expect(page.getByRole("button", { name: /^Unfollow / })).toBeVisible();
  await signOut(page);
  await signIn(page, "business@demo.bridgeconnect.test", "/profile");
  await expect(page.getByRole("link", { name: /[1-9]\d* followers?/ })).toBeVisible();
  await page.getByRole("link", { name: /followers?/ }).first().click();
  await expect(page.getByRole("heading", { name: "Followers" })).toBeVisible();
});

test("administrators publish a home banner and set limits", async ({ page }) => {
  const title = unique("Jobs fair this Saturday");
  await signIn(page, "owner@demo.bridgeconnect.test", "/admin/appearance");
  await page.getByRole("button", { name: "Add banner" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill(title);
  await dialog.getByLabel("Button text").fill("See jobs");
  await dialog.getByLabel("Opens").fill("/jobs");
  await dialog.getByRole("button", { name: "Add banner" }).click();
  await expect(page.getByText("Banner added.")).toBeVisible();
  await page.goto("/");
  await expect(page.getByText(title)).toBeVisible();

  await page.goto("/admin/settings");
  await expect(page.getByLabel("Posts per day")).toBeVisible();
  await expect(page.getByLabel("Post & listing photos")).toBeVisible();
  await expect(page.getByText("Automatic approval").first()).toBeVisible();
});

test("help, guidelines, privacy and terms are readable without signing in", async ({ page }) => {
  for (const [path, heading] of [["/help", "How to use BridgeConnect"], ["/guidelines", "Community guidelines"], ["/privacy", "Privacy policy"], ["/terms", "Terms of use"]] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  }
});
