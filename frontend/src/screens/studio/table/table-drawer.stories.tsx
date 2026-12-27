import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, waitFor } from "storybook/test"

import { TableDrawer } from "./table-drawer"

/**
 * The table's drawer under the map (Figma Layout, `10:729`): its top edge
 * drags, or takes the arrow keys, between a least height and `max`.
 */
const meta = {
  title: "Studio/Table/TableDrawer",
  component: TableDrawer,
  parameters: { width: "map" },
  decorators: [
    (Story) => (
      <div className="flex h-150 flex-col border">
        <div className="min-h-0 flex-1 bg-map-basemap" />
        <Story />
      </div>
    ),
  ],
  beforeEach: () => {
    localStorage.removeItem("studio.table-height")
  },
  args: {
    open: true,
    max: 400,
    children: <p className="p-3 type-label">Sections</p>,
  },
} satisfies Meta<typeof TableDrawer>

export default meta
type Story = StoryObj<typeof meta>

/** At its own height, 300: the edge is the border line until pointed at. */
export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("separator", { name: "Table height" })
    ).toHaveAttribute("aria-valuenow", "300")
  },
}

/** Arrow up makes it taller, up to the most the map leaves; kept in this browser. */
export const Taller: Story = {
  play: async ({ canvas, userEvent }) => {
    const edge = canvas.getByRole("separator", { name: "Table height" })
    await userEvent.tab()
    await expect(edge).toHaveFocus()
    await userEvent.keyboard("{Shift>}{ArrowUp}{ArrowUp}{/Shift}")
    await expect(edge).toHaveAttribute("aria-valuenow", "400")
    await expect(canvas.getByRole("region", { name: "Table" })).toHaveStyle({
      height: "400px",
    })
    await expect(localStorage.getItem("studio.table-height")).toBe("400")
  },
}

/** Home puts it back to its own height and forgets the kept one. */
export const BackToItsOwn: Story = {
  name: "Back to its own",
  beforeEach: () => {
    localStorage.setItem("studio.table-height", "200")
  },
  play: async ({ canvas, userEvent }) => {
    const edge = canvas.getByRole("separator", { name: "Table height" })
    await expect(edge).toHaveAttribute("aria-valuenow", "200")
    await userEvent.tab()
    await userEvent.keyboard("{Home}")
    await expect(edge).toHaveAttribute("aria-valuenow", "300")
    await expect(localStorage.getItem("studio.table-height")).toBeNull()
  },
}

/** A short window: the drawer fills the centre and has no edge to drag. */
export const Filling: Story = {
  args: { fill: true },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("separator")).toBeNull()
  },
}

/** Closed: nothing of it is there, for a screen reader too. */
export const Closed: Story = {
  args: { open: false },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("region", { name: "Table" })).toBeNull()
  },
}

/** Rows scrolled out of sight do not count: it closes from its own height. */
export const ClosesFromItsOwnHeight: Story = {
  name: "Closes from its own height",
  args: {
    children: (
      <div className="min-h-0 flex-1 overflow-auto">
        <div className="h-250 p-3 type-label">Many sections</div>
      </div>
    ),
  },
  play: async ({ canvas }) => {
    const drawer = canvas.getByRole("region", { name: "Table" })
    await waitFor(() =>
      expect(drawer.parentElement?.getBoundingClientRect().height).toBe(300)
    )
  },
}
