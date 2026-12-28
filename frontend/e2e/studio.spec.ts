import { expect, test, type Page } from "@playwright/test"

/*
 * The flows a person cannot do without, on the invented sample, in the
 * built app with no map token. What each part does in detail is a story or
 * an RTL test; these check that the four regions work together: the Agent,
 * the left list, the map with its table and the right panel.
 */

// A returning visitor: the Help tour, which starts on a first visit, is seen.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("studio.tour-seen", "1"))
})

const mapBar = (page: Page) => page.getByRole("group", { name: "Map bar" })
const table = (page: Page) => page.getByRole("region", { name: "Table" })

/** The table's rows of sections (not its group rows or footer). */
const sectionRows = (page: Page) =>
  table(page).locator("tbody tr[aria-selected]")

test("Studio opens with the list alone; the Agent, the table and Details closed", async ({
  page,
}) => {
  await page.goto("/")
  await expect(page.getByRole("complementary", { name: "Agent" })).toHaveCount(
    0
  )
  await expect(page.getByRole("navigation", { name: "Network" })).toBeVisible()
  await expect(table(page)).toHaveCount(0)
  await expect(
    mapBar(page).getByRole("button", { name: "Table" })
  ).toHaveAttribute("aria-pressed", "false")
  await expect(
    mapBar(page).getByRole("button", { name: "Details" })
  ).toHaveAttribute("aria-pressed", "false")
})

test("a pipeline chosen in the list is what the table lists, and a link keeps it", async ({
  page,
}) => {
  await page.goto("/")
  await mapBar(page).getByRole("button", { name: "Table" }).click()
  const all = await sectionRows(page).count()

  await page
    .getByRole("button", { name: /^Calder Valley, \d+ sections$/ })
    .click()
  await expect(page).toHaveURL(/[?&]c=/)
  await expect(
    page.getByRole("complementary", { name: "Details" }).getByRole("heading", {
      name: "Calder Valley",
    })
  ).toBeVisible()
  const chosen = await sectionRows(page).count()
  expect(chosen).toBeGreaterThan(0)
  expect(chosen).toBeLessThan(all)

  // The address opens the same view.
  await page.reload()
  await expect(table(page)).toContainText("Pipeline is Calder Valley")
  expect(await sectionRows(page).count()).toBe(chosen)
})

test("a filter narrows the table, shows on the map bar and stays in the link", async ({
  page,
}) => {
  await page.goto("/")
  await mapBar(page).getByRole("button", { name: "Table" }).click()
  const all = await sectionRows(page).count()

  await table(page)
    .getByRole("button", { name: /^Filter/ })
    .click()
  await page.getByRole("button", { name: "Add filter" }).click()
  await page
    .getByRole("list", { name: "Facts" })
    .getByRole("button", { name: /First seen/ })
    .click()
  await page.getByRole("spinbutton", { name: "First seen from" }).fill("1800")
  await page.getByRole("spinbutton", { name: "First seen to" }).fill("1935")
  await page.keyboard.press("Escape")

  await expect.poll(() => sectionRows(page).count()).toBeLessThan(all)
  await expect(
    mapBar(page).getByRole("button", { name: "Filter · 1" })
  ).toBeVisible()
  await expect(page).toHaveURL(/[?&]r=first_seen/)
})

test("a section's name in the table opens Details, and a cell's edit shows there", async ({
  page,
}) => {
  await page.goto("/")
  await mapBar(page).getByRole("button", { name: "Table" }).click()
  const row = sectionRows(page).first()
  const name = row.getByRole("button", { name: /^Go to .* on the map$/ })
  const label = (await name.getAttribute("aria-label")) ?? ""
  const section = label.replace(/^Go to /, "").replace(/ on the map$/, "")
  await name.click()

  const details = page.getByRole("complementary", { name: "Details" })
  await expect(
    details.getByRole("heading", { level: 2 }).first()
  ).toContainText(section)

  // Owner, typed in the table, is the value Details shows.
  await row.getByRole("button", { name: /edit Owner/ }).click()
  const box = page.getByRole("combobox", { name: /Owner/ }).first()
  await box.fill("Ferngate Gas Co.")
  await box.press("Enter")
  await expect(row).toContainText("Ferngate Gas Co.")
  await expect(details).toContainText("Ferngate Gas Co.")
})

test("Tab walks every row of Details, stopping at Find a source, and back", async ({
  page,
}) => {
  await page.goto("/?sel=s-0142")
  const details = page.getByRole("tabpanel", { name: "Details" })
  const status = details.getByRole("button", { name: "Status: Unknown" })
  const find = details.getByRole("button", {
    name: "Find a source for Status",
  })
  const build = details.getByRole("button", { name: "Build date: Unknown" })
  await status.focus()
  await page.keyboard.press("Tab")
  await expect(find).toBeFocused()
  await page.keyboard.press("Tab")
  await expect(build).toBeFocused()
  await page.keyboard.press("Shift+Tab")
  await expect(find).toBeFocused()
  await page.keyboard.press("Shift+Tab")
  await expect(status).toBeFocused()
})
