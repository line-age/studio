import { expect, test, type Page } from "@playwright/test"

/*
 * The Studio screen at 200% zoom: a 1728 px wide window shows 864 by 500 CSS
 * pixels (WCAG 1.4.10, reflow). With no room for the side regions beside a
 * working map, only one shows: the one asked for last.
 */

test.use({ viewport: { width: 864, height: 500 } })

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("studio.tour-seen", "1"))
})

/** Side regions that take room on screen now. */
async function shownRegions(page: Page) {
  const shown: string[] = []
  for (const name of ["Agent", "List", "Details"]) {
    const region = page.getByRole("complementary", { name, exact: true })
    if ((await region.count()) === 0) continue
    const box = await region.boundingBox()
    if (box && box.width > 0 && box.x < 864 && box.x + box.width > 0)
      shown.push(name)
  }
  return shown
}

test("at 200% zoom the page never scrolls sideways, and a click on a pipeline brings Details alone", async ({
  page,
}) => {
  await page.goto("/")
  await expect(page.getByRole("navigation", { name: "Network" })).toBeVisible()
  await expect.poll(async () => (await shownRegions(page)).length).toBe(1)

  await page
    .getByRole("button", { name: /^Calder Valley, \d+ sections$/ })
    .click()
  await expect.poll(() => shownRegions(page)).toEqual(["Details"])

  const sideways = await page
    .locator("html")
    .evaluate((html) => html.scrollWidth - html.clientWidth)
  expect(sideways).toBeLessThanOrEqual(0)

  // The map bar's List brings the list in front again.
  await page
    .getByRole("group", { name: "Map bar" })
    .getByRole("button", { name: "List" })
    .click()
  await expect.poll(() => shownRegions(page)).toEqual(["List"])
})
