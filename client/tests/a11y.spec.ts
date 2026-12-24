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
  await expect(
    page.getByRole("heading", { name: "Explore properties" })
  ).toBeVisible();

  await expect(
    page.getByRole("link", { name: /View details for/ }).first()
  ).toBeVisible();

  await expect(
    page.getByRole("status").filter({
      hasText: /[1-9]\d* database listings available/,
    })
  ).toBeVisible();
}

async function sponsoredListingIndex(page: Page) {
  const propertyPath = process.env.A11Y_SPONSORED_PROPERTY;

  // The CI fixture contains a sponsor on the first property.
  if (!propertyPath) return 0;

  // Live environments can select a known sponsored property.
  const paths = await page
    .getByRole("link", { name: /View details for/ })
    .evaluateAll((links) =>
      links.map((link) => link.getAttribute("href"))
    );

  const index = paths.indexOf(propertyPath);

  expect(
    index,
    `Sponsored property not found: ${propertyPath}`
  ).toBeGreaterThanOrEqual(0);

  return index;
}

test("WCAG 2.1 A/AA scan of listing and sponsored detail pages", async ({
  page,
}) => {
  await openListings(page);
  await audit(page);

  const index = await sponsoredListingIndex(page);

  await page
    .getByRole("link", { name: /View details for/ })
    .nth(index)
    .click();

  await expect(
    page.getByRole("complementary", { name: "Sponsored content" })
  ).toBeVisible();

  await expect(
    page.getByRole("link", { name: /opens in a new tab/ })
  ).toBeVisible();

  await audit(page);
});

test("keyboard navigation through filters, listing card and sponsor", async ({
  page,
}) => {
  await openListings(page);

  const index = await sponsoredListingIndex(page);

  for (const name of [
    "Property type",
    "Minimum price",
    "Maximum price",
  ]) {
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("combobox", { name, exact: true })
    ).toBeFocused();
  }

  await page.keyboard.press("Tab");

  await expect(
    page.getByRole("button", { name: "Search listings" })
  ).toBeFocused();

  const links = page.getByRole("link", { name: /View details for/ });
  const favorites = page.getByRole("button", { name: /Save favorite:/ });

  for (let i = 0; i <= index; i++) {
    await page.keyboard.press("Tab");
    await expect(links.nth(i)).toBeFocused();

    await page.keyboard.press("Tab");
    await expect(favorites.nth(i)).toBeFocused();
  }

  await page.keyboard.press("Shift+Tab");
  await expect(links.nth(index)).toBeFocused();

  await page.keyboard.press("Enter");

  await expect(
    page.getByRole("complementary", { name: "Sponsored content" })
  ).toBeVisible();

  await page.locator("body").click({ position: { x: 1, y: 1 } });

  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Back to property listings" })
  ).toBeFocused();

  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: /Save favorite:/ })
  ).toBeFocused();

  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: /opens in a new tab/ })
  ).toBeFocused();
});