import { expect, test, type Page } from "@playwright/test"

/*
 * The Studio screen at 200% zoom: a 1728 px wide window shows 864 by 500 CSS
 * pixels (WCAG 1.4.10, reflow; plan 008, 3.3). Both side panels open leave
 * the map a sliver, so when there is no room for both beside a working map
 * only one shows (B11; plan 008, 4.5): the one asked for last.
 */

test.use({ viewport: { width: 864, height: 500 } })

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("studio.tour-seen", "1"))
})

/** Side panels that take room on screen now. */
async function shownPanels(page: Page) {
  const shown: string[] = []
  for (const name of ["Network", "Agent", "Selection"]) {
    const panel = page.getByRole("complementary", { name, exact: true })
    if ((await panel.count()) === 0) continue
    const box = await panel.boundingBox()
    if (box && box.width > 0 && box.x < 864 && box.x + box.width > 0)
      shown.push(name)
  }
  return shown
}

test("at 200% zoom, with a pipeline chosen, the page never scrolls sideways and one side panel shows", async ({
  page,
}) => {
  await page.goto("/")
  await expect(page.getByRole("tree", { name: "Network" })).toBeVisible()
  // Choosing a pipeline opens the Selection panel beside the list.
  await page
    .getByRole("treeitem", { name: /Calder Valley/ })
    .first()
    .click()
  await expect(
    page.getByRole("complementary", { name: "Selection" }).getByRole("heading")
  ).toHaveText("Calder Valley")

  const sideways = await page
    .locator("html")
    .evaluate((html) => html.scrollWidth - html.clientWidth)
  expect(sideways).toBeLessThanOrEqual(0)
  await expect.poll(() => shownPanels(page)).toEqual(["Selection"])

  // The rail brings the list in front; its own item puts it back behind.
  const rail = page.getByRole("navigation", { name: "Panels" })
  await rail.getByRole("button", { name: "Network" }).click()
  await expect.poll(() => shownPanels(page)).toEqual(["Network"])
  await rail.getByRole("button", { name: "Network" }).click()
  await expect.poll(() => shownPanels(page)).toEqual(["Selection"])

  // A new choice brings the Selection in front again.
  await rail.getByRole("button", { name: "Network" }).click()
  await page
    .getByRole("treeitem", { level: 1 })
    .filter({ hasNotText: "Calder Valley" })
    .first()
    .click()
  await expect.poll(() => shownPanels(page)).toEqual(["Selection"])
  await expect(
    page.getByRole("complementary", { name: "Selection" }).getByRole("heading")
  ).not.toHaveText("Calder Valley")
})

test("at 200% zoom, ticking in the list keeps it in front and focused; choosing moves focus to the Selection", async ({
  page,
}) => {
  await page.goto("/")
  const tree = page.getByRole("tree", { name: "Network" })
  await tree
    .getByRole("treeitem", { name: /Calder Valley/ })
    .first()
    .click()
  await expect.poll(() => shownPanels(page)).toEqual(["Selection"])

  const rail = page.getByRole("navigation", { name: "Panels" })
  await rail.getByRole("button", { name: "Network" }).click()
  await expect.poll(() => shownPanels(page)).toEqual(["Network"])
  // A tick builds the selection: the list stays, and so does focus.
  const box = tree.getByRole("checkbox", { name: "Select Tolland" })
  await box.click()
  await expect(box).toBeChecked()
  await expect.poll(() => shownPanels(page)).toEqual(["Network"])
  await expect(box).toBeFocused()

  // Choosing a row swaps to the Selection, and focus goes with it.
  await tree
    .getByRole("treeitem", { name: /Adair trunk/ })
    .first()
    .click()
  await expect.poll(() => shownPanels(page)).toEqual(["Selection"])
  await expect
    .poll(() =>
      page
        .getByRole("complementary", { name: "Selection" })
        .evaluate((el) => el.contains(el.ownerDocument.activeElement))
    )
    .toBe(true)
})

test("at 200% zoom, the tour shows the list again when stepping back past a borrowed selection", async ({
  page,
}) => {
  await page.goto("/")
  await expect(page.getByRole("tree", { name: "Network" })).toBeVisible()
  await page.getByRole("button", { name: "Help" }).click()
  await page.getByRole("menuitem", { name: "Take the tour" }).click()
  const next = page.getByRole("button", { name: "Next" })
  const back = page.getByRole("button", { name: "Back" })
  // On to "Claims", which borrows a section, so the Selection is in front.
  for (let i = 0; i < 6; i++) await next.click()
  await expect(page.getByRole("heading", { name: "Claims" })).toBeVisible()
  await expect.poll(() => shownPanels(page)).toEqual(["Selection"])
  // Back to "Switch, search and filters": the list must show.
  for (let i = 0; i < 4; i++) await back.click()
  await expect(
    page.getByRole("heading", { name: "Switch, search and filters" })
  ).toBeVisible()
  await expect.poll(() => shownPanels(page)).toEqual(["Network"])
})
