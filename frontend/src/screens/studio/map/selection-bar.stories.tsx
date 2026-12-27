import type { Decorator, Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor } from "storybook/test"

import { SelectionBar } from "./selection-bar"
import { ToolBar } from "./tool-bar"

/**
 * The menu closed by its last pick has gone: reopened while it still fades
 * out, its items take no pointer (seen under load in the Playwright image).
 */
async function menuGone() {
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull())
}

/**
 * What is selected while several sections are, as one pill at the top centre
 * of the map, kept simple for any network (the owner, 2026-12-14): the
 * selection's menu, "3 selected", a thin rule, then Ask. Shown inside a strip
 * of map.
 */
const meta = {
  title: "Studio/Map/SelectionBar",
  component: SelectionBar,
  args: {
    count: 3,
    onAsk: fn(),
    onShowOnMap: fn(),
    onClear: fn(),
  },
  parameters: { width: "chat-wide" },
  decorators: [
    (Story) => (
      <div className="relative h-16 w-full rounded-md bg-muted">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SelectionBar>

export default meta
type Story = StoryObj<typeof meta>

/**
 * Several sections: the count and Ask, nothing else. Show on map and Clear
 * selection are in the menu; Clear is never a button on the bar.
 */
export const Plain: Story = {
  play: async ({ canvas, userEvent, args, step }) => {
    await expect(canvas.getByRole("status")).toHaveTextContent(/^3 selected$/)
    const ask = canvas.getByRole("button", {
      name: "Ask the Agent about 3 sections",
    })
    await expect(ask).toHaveTextContent("Ask")
    await userEvent.click(ask)
    await expect(args.onAsk).toHaveBeenCalled()
    await expect(canvas.queryByRole("button", { name: /Clear/ })).toBeNull()

    await step("Show on map from the menu", async () => {
      await userEvent.click(
        canvas.getByRole("button", { name: "Selection menu" })
      )
      // Nothing is hidden: neither hidden item is offered.
      await expect(
        screen.queryByRole("menuitem", { name: /hidden|only what shows/ })
      ).toBeNull()
      await userEvent.click(
        await screen.findByRole("menuitem", { name: "Show on map" })
      )
      await expect(args.onShowOnMap).toHaveBeenCalled()
    })

    await step("Clear selection from the menu", async () => {
      await menuGone()
      await userEvent.click(
        canvas.getByRole("button", { name: "Selection menu" })
      )
      await userEvent.click(
        await screen.findByRole("menuitem", { name: "Clear selection" })
      )
      await expect(args.onClear).toHaveBeenCalled()
      await menuGone()
    })
  },
}

/**
 * One section: the same pill and menu (the owner, 2026-12-14), since a click
 * opens Details and no card stands in for it.
 */
export const OneSelected: Story = {
  name: "One selected",
  args: { count: 1 },
  play: async ({ canvas, userEvent, args }) => {
    await expect(canvas.getByRole("status")).toHaveTextContent(/^1 selected$/)
    await userEvent.click(
      canvas.getByRole("button", { name: "Ask the Agent about 1 section" })
    )
    await expect(args.onAsk).toHaveBeenCalled()
  },
}

/**
 * Made by the chat: the bar still reads only the count; the rule is its
 * tooltip and is read out with it (tested in `selection-bar.test.tsx`, since
 * hover in a story is flaky).
 */
export const ChatMade: Story = {
  name: "Made by the chat",
  args: { count: 131, rule: "in Calder County" },
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getByText("131 selected")).toBeVisible())
    // Read out with the count, but not drawn on the bar: about a pixel.
    const rule = canvas.getByText("in Calder County", { exact: false })
    await expect(rule.getBoundingClientRect().width).toBeLessThan(2)
  },
}

/**
 * Some are on a hidden line: still blue on the map; the bar says nothing of
 * it, the menu offers to show them or keep only what shows.
 */
export const WithHidden: Story = {
  name: "With hidden ones",
  args: {
    hidden: { count: 2, onShow: fn() },
    onSelectShown: fn(),
  },
  play: async ({ canvas, userEvent, args }) => {
    await expect(canvas.getByRole("status")).toHaveTextContent(/^3 selected$/)
    await userEvent.click(
      canvas.getByRole("button", { name: "Selection menu" })
    )
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Show 2 hidden" })
    )
    await expect(args.hidden?.onShow).toHaveBeenCalled()
    await menuGone()
    await userEvent.click(
      canvas.getByRole("button", { name: "Selection menu" })
    )
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Select only what shows" })
    )
    await expect(args.onSelectShown).toHaveBeenCalled()
    await menuGone()
  },
}

/**
 * A narrow map (the chat, the list and the right panel open): the pill stays
 * in the space left of the column of tiles, Ask whole and 12 short of it.
 */
export const NarrowMap: Story = {
  name: "Narrow map",
  args: { count: 1204 },
  decorators: [
    (Story) => (
      <div className="relative h-16 w-75 rounded-md bg-muted">
        <Story />
        <div
          data-testid="tiles"
          className="absolute top-3 right-3 size-7.5 rounded-lg border bg-background"
        />
      </div>
    ),
  ],
  play: async ({ canvas }) => {
    const ask = canvas
      .getByRole("button", { name: "Ask the Agent about 1,204 sections" })
      .getBoundingClientRect()
    const tiles = canvas.getByTestId("tiles")
    const map = tiles.parentElement!.getBoundingClientRect()
    await expect(ask.width).toBeGreaterThan(40)
    await expect(ask.left).toBeGreaterThanOrEqual(map.left)
    await expect(ask.right).toBeLessThanOrEqual(
      tiles.getBoundingClientRect().left - 12 + 0.5
    )
    await expect(canvas.getByRole("status")).toHaveTextContent("1,204 selected")
  },
}

const besideTheToolBar: Decorator = (Story) => (
  <div className="relative h-16 w-full">
    <Story />
    <div className="absolute bottom-0 left-3">
      <ToolBar tool="select" onToolChange={() => undefined} />
    </div>
  </div>
)

/**
 * One family with the map's own controls: beside the ToolBar it is the same
 * height, and its menu button and Ask are the ToolBar's 30.
 */
export const BesideTheToolBar: Story = {
  name: "Beside the ToolBar",
  decorators: [besideTheToolBar],
  play: async ({ canvas }) => {
    const pill = canvas.getByRole("group", { name: "Selection" })
    const tools = canvas.getByRole("toolbar", { name: "Map tools" })
    await expect(pill.getBoundingClientRect().height).toBeCloseTo(
      tools.getBoundingClientRect().height
    )
    const select = canvas.getByRole("button", { name: "Select (V)" })
    const height = select.getBoundingClientRect().height
    await expect(
      canvas
        .getByRole("button", { name: "Ask the Agent about 3 sections" })
        .getBoundingClientRect().height
    ).toBeCloseTo(height)
    await expect(
      canvas
        .getByRole("button", { name: "Selection menu" })
        .getBoundingClientRect().height
    ).toBeCloseTo(height)
  },
}
