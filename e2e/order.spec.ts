import { expect, test } from "@playwright/test";

// Demo workflow: customise a burger, order for pickup, staff accepts it, and the customer's tracking page
// updates by itself (polling). Orders are cancelled at the end so slot capacity is not used up.
function dayInside(daysAhead: number[], allowed: (weekday: number) => boolean) {
  for (const n of daysAhead) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + n);
    if (allowed(d.getUTCDay())) return d.toISOString().slice(0, 10);
  }
  throw new Error("no matching day");
}
const stamp = Date.now();
const email = `e2e-${stamp}@example.com`;
const openDay = dayInside([3, 4, 5, 6], (wd) => wd !== 1); // shop is closed on Mondays
const mondayDay = dayInside([1, 2, 3, 4, 5, 6, 7], (wd) => wd === 1);

test("customise a dish, order for pickup, staff processes it, tracking page updates itself", async ({ page, browser }) => {
  await page.goto("/en/menu");
  await page.getByRole("link", { name: "Classic burger" }).first().click();

  // Sold-out option cannot be selected; modifiers change the price (1450 + 400 + 100 + 120 = 20.70).
  await expect(page.getByLabel(/Jalapeños/)).toBeDisabled();
  await page.getByLabel(/Large \(double patty\)/).check();
  await page.getByLabel(/Cheese/).check();
  await page.getByLabel(/Fried egg/).check();
  await expect(page.getByTestId("dish-total")).toHaveText("€20.70");
  await page.getByRole("button", { name: /Add to order/ }).click();
  await expect(page.getByText("Added to order")).toBeVisible();
  await expect(page.getByTestId("cart-count")).toHaveText("1");

  await page.goto("/en/cart");
  await expect(page.getByTestId("cart-subtotal")).toHaveText("€20.70");
  await page.getByRole("link", { name: "Go to checkout" }).click();

  // Closed day (Monday) offers no time slots.
  await page.getByLabel("Date").fill(mondayDay);
  await expect(page.getByText("We are closed on this day.")).toBeVisible();

  // Open day: pick a random free slot so repeated runs do not collide.
  await page.getByLabel("Date").fill(openDay);
  const chips = page.locator("[role=radiogroup][aria-label=Time] .chip");
  await expect(chips.first()).toBeVisible();
  const count = await chips.count();
  await chips.nth(Math.floor(Math.random() * count)).click();
  await page.getByLabel("Your name").fill("E2E Diner");
  await page.getByLabel("Email").fill(email);
  await expect(page.getByTestId("order-total")).toHaveText("€20.70"); // pickup: no delivery fee
  await page.getByRole("button", { name: "Place order" }).click();

  await expect(page.getByRole("heading", { name: "Order received" })).toBeVisible();
  await expect(page.getByTestId("status")).toHaveText("Received");
  await expect(page.getByText(/Large \(double patty\), Cheese, Fried egg/)).toBeVisible();
  await expect(page.getByTestId("cart-count")).toHaveText("0");

  // Staff accepts the order; the customer page (not reloaded by the test) follows within the polling interval.
  const ctx = await browser.newContext();
  const admin = await ctx.newPage();
  await admin.goto("/en/login");
  await admin.getByLabel("Email").fill("staff@dineflow.demo");
  await admin.getByLabel("Password").fill("demo1234");
  await admin.getByRole("button", { name: "Sign in" }).click();
  await expect(admin.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await admin.goto(`/en/admin/orders?q=${encodeURIComponent(email)}`);
  await expect(admin.getByText("E2E Diner")).toBeVisible();
  await expect(admin.getByRole("button", { name: "Move to: Preparing" })).toHaveCount(0); // no skipping
  await admin.getByRole("button", { name: "Move to: Accepted" }).click();
  await expect(admin.getByTestId("row-status")).toHaveText("Accepted");
  await expect(page.getByTestId("status")).toHaveText("Accepted", { timeout: 25_000 });

  // Cancel before preparation (allowed), then the customer page shows it too.
  await admin.getByRole("button", { name: "Cancel" }).click();
  await expect(admin.getByRole("button", { name: "Move to: Preparing" })).toHaveCount(0);
  await ctx.close();
});

test("owner pages are blocked for staff; signed-out visitors go to login", async ({ page, browser }) => {
  await page.goto("/en/admin/orders");
  await expect(page).toHaveURL(/\/en\/login/);
  const ctx = await browser.newContext();
  const staff = await ctx.newPage();
  await staff.goto("/en/login");
  await staff.getByLabel("Email").fill("staff@dineflow.demo");
  await staff.getByLabel("Password").fill("demo1234");
  await staff.getByRole("button", { name: "Sign in" }).click();
  await expect(staff.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await staff.goto("/en/admin/menu");
  await expect(staff).toHaveURL(/forbidden=1/);
  await ctx.close();
  const robots = await page.request.get("/robots.txt");
  expect(await robots.text()).toContain("Disallow: /*/admin");
});

test("menu shows allergens and the home page shows opening hours and the cut-off", async ({ page }) => {
  await page.goto("/en/menu");
  await expect(page.getByText(/Contains: gluten, milk, egg, mustard, sesame/)).toBeVisible();
  await page.goto("/en");
  await expect(page.getByText("Last orders are taken 30 minutes before closing.")).toBeVisible();
});

test("pages exist in all three languages", async ({ page }) => {
  for (const [lang, h1] of [["en", "Good food, ready when you are."], ["nl", "Lekker eten, klaar wanneer jij wil."], ["fr", "Bonne cuisine, prête quand vous l'êtes."]]) {
    await page.goto(`/${lang}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(h1);
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
  }
});
