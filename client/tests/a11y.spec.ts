import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function audit(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
}

async function openListings(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Explore properties" })).toBeVisible();
  await expect(page.getByRole("link", { name: /View details for/ }).first()).toBeVisible();
  // Wait for the actual API-backed UI; an empty or failed API cannot silently pass.
  await expect(page.getByRole("status").filter({ hasText: /[1-9]\d* database listings available/ })).toBeVisible();
}

test("WCAG 2.1 A/AA scan of listing and sponsored detail pages", async ({ page }) => {
  await openListings(page);
  await audit(page);
  await page.getByRole("link", { name: /View details for/ }).first().click();
  await expect(page.getByRole("complementary", { name: "Sponsored content" })).toBeVisible();
  await expect(page.getByRole("link", { name: /opens in a new tab/ })).toBeVisible();
  await audit(page);
});

test("keyboard navigation through filters, listing card and sponsor", async ({ page }) => {
  await openListings(page);
  for (const name of ["Property type", "Minimum price", "Maximum price"]) {
    await page.keyboard.press("Tab");
    await expect(page.getByRole("combobox", { name, exact: true })).toBeFocused();
  }
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Search listings" })).toBeFocused();
  await page.keyboard.press("Tab");
  const firstLink = page.getByRole("link", { name: /View details for/ }).first();
  await expect(firstLink).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: /Save favorite:/ }).first()).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(firstLink).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("complementary", { name: "Sponsored content" })).toBeVisible();
  // A full navigation can initially focus the body or a heading. Reset to top of tab order.
  await page.locator("body").click({ position: { x: 1, y: 1 } });
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Back to property listings" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: /Save favorite:/ })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: /opens in a new tab/ })).toBeFocused();
});
