import { expect, test, type Locator } from "@playwright/test"

test.use({ viewport: { width: 1728, height: 1000 } })

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("studio.tour-seen", "1"))
})

async function gap(button: Locator, popup: Locator) {
  const b = await button.boundingBox()
  const m = await popup.boundingBox()
  if (!b || !m) throw new Error("not on screen")
  return m.y >= b.y ? m.y - (b.y + b.height) : b.y - (m.y + m.height)
}

test("a column's menu low on the screen opens beside its button", async ({
  page,
}) => {
  await page.goto("/")
  await page.getByRole("button", { name: "Table", exact: true }).click()
  const table = page.getByRole("region", { name: "Table" })
  const head = table
    .getByRole("columnheader", { name: /Owner/ })
    .getByRole("button")
    .first()
  await head.click()
  const menu = page.getByRole("menu")
  await expect(menu).toBeVisible()
  const apart = await gap(head, menu)
  expect(apart).toBeGreaterThanOrEqual(0)
  expect(apart).toBeLessThan(12)
})

test("the filter's list of facts opens beside Add filter", async ({ page }) => {
  await page.goto("/")
  await page.getByRole("button", { name: "Table", exact: true }).click()
  const table = page.getByRole("region", { name: "Table" })
  await table.getByRole("button", { name: /^Filter/ }).click()
  const add = page.getByRole("button", { name: "Add filter" })
  await add.click()
  const search = page.getByPlaceholder("Search facts")
  await expect(search).toBeVisible()
  const list = search.locator("xpath=ancestor::*[@data-side][1]")
  const apart = await gap(add, list)
  expect(apart).toBeGreaterThanOrEqual(0)
  expect(apart).toBeLessThan(12)
})

test("a menu at the window's right edge stays inside it", async ({ page }) => {
  await page.goto("/")
  await page.getByRole("button", { name: "Help", exact: true }).click()
  const menu = page.getByRole("menu")
  await expect(menu).toBeVisible()
  const box = await menu.boundingBox()
  if (!box) throw new Error("not on screen")
  expect(box.x + box.width).toBeLessThanOrEqual(1728)
  const sideways = await page
    .locator("html")
    .evaluate((html) => html.scrollWidth - html.clientWidth)
  expect(sideways).toBeLessThanOrEqual(0)
})
