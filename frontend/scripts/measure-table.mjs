import { chromium } from "playwright"

const url = process.argv[2]
const runs = Number(process.env.RUNS ?? 5)
if (!url) {
  console.error("usage: pnpm measure:table <url of a built Studio>")
  process.exit(1)
}

const browser = await chromium.launch({
  args: process.env.GPU
    ? [
        "--use-angle=metal",
        "--enable-gpu-rasterization",
        "--ignore-gpu-blocklist",
      ]
    : [],
})
const page = await browser.newPage({ viewport: { width: 1728, height: 1000 } })
page.setDefaultTimeout(Number(process.env.TIMEOUT ?? 120000))
if (process.env.NO_BASEMAP) await page.route(/mapbox\.com/, (r) => r.abort())
await page.addInitScript(() => {
  localStorage.setItem("studio.tour-seen", "1")
  window.__events = []
  window.__long = []
  new PerformanceObserver((list) =>
    window.__events.push(
      ...list
        .getEntries()
        .filter((e) => e.interactionId > 0)
        .map((e) => e.duration)
    )
  ).observe({ type: "event", durationThreshold: 16 })
  new PerformanceObserver((list) =>
    window.__long.push(...list.getEntries().map((e) => e.duration))
  ).observe({ type: "longtask" })
})
await page.goto(url)

const tableButton = page.getByRole("button", { name: "Table", exact: true })
await tableButton.first().waitFor()
await page.waitForTimeout(3000)
const table = page.getByRole("region", { name: "Table" })
const rows = () => table.locator("tbody tr[aria-selected]")
const settle = () => page.waitForTimeout(400)
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
const results = {}

async function once(act) {
  await page.evaluate(() => {
    window.__events = []
    window.__long = []
  })
  const started = Date.now()
  await act()
  const wall = Date.now() - started
  await settle()
  return page.evaluate(
    (wall) => ({
      paint: Math.max(0, ...window.__events),
      long: window.__long.reduce((a, b) => a + b, 0),
      wall,
    }),
    wall
  )
}

async function measure(name, act, { before, after } = {}) {
  try {
    const xs = []
    for (let i = 0; i < runs; i++) {
      if (before) await before()
      xs.push(await once(act))
      if (after) await after()
    }
    results[name] = {
      paint_ms: median(xs.map((x) => x.paint)),
      paint_worst_ms: Math.max(...xs.map((x) => x.paint)),
      wall_ms: median(xs.map((x) => x.wall)),
      long_tasks_ms: Math.round(median(xs.map((x) => x.long))),
    }
  } catch (error) {
    results[name] = { failed: error.message.split("\n")[0] }
    await page.keyboard.press("Escape")
  }
  console.log(name, JSON.stringify(results[name]))
}

const openTable = async () => {
  await tableButton.first().click({ noWaitAfter: true })
  await rows().first().waitFor()
}
const closeTable = async () => {
  await tableButton.first().click({ noWaitAfter: true })
  await table.waitFor({ state: "detached" })
}
const menuItem = (name) =>
  page
    .getByRole("menuitem", { name })
    .or(page.getByRole("menuitemradio", { name }))

await measure("open the table", openTable, { after: closeTable })
await openTable()
results.rows_in_page = await rows().count()
results.elements_in_page = await page.evaluate(
  () => document.querySelectorAll("*").length
)
console.log(
  "rows in page",
  results.rows_in_page,
  "elements",
  results.elements_in_page
)

await measure("tick a row", () =>
  rows().nth(1).getByRole("checkbox").click({ force: true })
)
await page.keyboard.press("Escape")

await measure(
  "start a cell edit",
  () =>
    rows()
      .nth(2)
      .getByRole("button", { name: /, edit / })
      .first()
      .click(),
  {
    after: async () => {
      await page.keyboard.press("Escape")
      await settle()
    },
  }
)

await table.getByRole("button", { name: "Search", exact: true }).click()
await table.getByLabel("Search sections").focus()
await measure("type a letter in Search", () => page.keyboard.type("a"), {
  after: async () => {
    await page.keyboard.press("Backspace")
    await settle()
  },
})
await table.getByRole("button", { name: "Close the search" }).click()

let descending = false
await measure(
  "sort by First seen",
  () => menuItem(descending ? "Sort Z to A" : "Sort A to Z").click(),
  {
    before: async () => {
      descending = !descending
      await table
        .getByRole("columnheader", { name: /First seen/ })
        .getByRole("button")
        .first()
        .click()
    },
  }
)

const groupButton = () => table.getByRole("button", { name: /^Group/ }).first()
await measure(
  "group by line",
  () =>
    menuItem(/^(Pipeline|Line)\b/)
      .first()
      .click(),
  {
    before: () => groupButton().click(),
    after: async () => {
      await groupButton().click()
      await menuItem("None").first().click()
      await settle()
    },
  }
)

await measure("go to a section by its name", () =>
  rows()
    .nth(3)
    .getByRole("button", { name: /^Go to / })
    .click()
)

const scroller = table.locator("div.overflow-auto").first()
results["scroll 30 wheel steps"] = await once(async () => {
  await scroller.hover()
  for (let i = 0; i < 30; i++) {
    await page.mouse.wheel(0, 3000)
    await page.waitForTimeout(30)
  }
})
console.log(
  "scroll 30 wheel steps",
  JSON.stringify(results["scroll 30 wheel steps"])
)

await browser.close()
if (process.env.OUT) {
  const { writeFileSync } = await import("node:fs")
  writeFileSync(process.env.OUT, JSON.stringify(results, null, 2))
}
