import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor } from "storybook/test"

import { HeadCell } from "./head-cell"

/** A column's head (Figma HeadCell, `6:320`). */
const meta = {
  title: "Studio/Table/HeadCell",
  component: HeadCell,
  decorators: [
    (Story, { args }) => (
      <table className="table-fixed" style={{ width: args.width }}>
        <thead>
          <tr>
            <Story />
          </tr>
        </thead>
      </table>
    ),
  ],
  args: {
    label: "Owner",
    type: "text",
    width: 150,
    onSort: fn(),
    onHide: fn(),
  },
} satisfies Meta<typeof HeadCell>

export default meta
type Story = StoryObj<typeof meta>

/** A plain column: badge, name, chevron; the chevron opens its menu. */
export const Default: Story = {
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Owner" }))
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Hide column" })
    )
    await expect(args.onHide).toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull())
  },
}

/** A column that is not an attribute: a small word after its name, and where it is from on pointing. */
export const NotAnAttribute: Story = {
  name: "Not an attribute",
  args: {
    label: "Created",
    origin: {
      word: "record",
      note: "Part of the section's record (feature), not an attribute.",
    },
  },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText("record")).toBeVisible()
    const head = canvas.getByRole("button", { name: "Created" })
    await expect(head).toHaveAccessibleDescription(
      "Part of the section's record (feature), not an attribute."
    )
    await userEvent.hover(head)
    await expect(
      await screen.findByText(
        "Created: Part of the section's record (feature), not an attribute."
      )
    ).toBeInTheDocument()
  },
}

/** The name column, tinted (Key=yes). */
export const Name: Story = {
  args: { label: "Section", name: true, width: 214, onHide: undefined },
}

/** Sorted Z to A: the arrow takes the chevron's place, in blue. */
export const Sorted: Story = {
  args: { label: "Diameter", type: "number", width: 100, sorted: "desc" },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("columnheader")).toHaveAttribute(
      "aria-sort",
      "descending"
    )
  },
}

/**
 * Too narrow for its name: it is cut short, and pointing at it or keyboard
 * focus shows it whole in a tooltip. Hover in a story is flaky (see
 * WarningMark), so the tooltip is tested in `head-cell.test.tsx`.
 */
export const CutShort: Story = {
  name: "Cut short",
  args: { label: "First seen", type: "number", width: 70 },
}

/** Its right edge: the arrow keys make the column wider or narrower. */
export const Resized: Story = {
  args: { onResize: fn(), onResetWidth: fn() },
  play: async ({ canvas, userEvent, args }) => {
    const edge = canvas.getByRole("separator", { name: "Owner column width" })
    edge.focus()
    await userEvent.keyboard("{ArrowRight}")
    await expect(args.onResize).toHaveBeenLastCalledWith(166)
    await userEvent.keyboard("{Home}")
    await expect(args.onResetWidth).toHaveBeenCalled()
  },
}

/** Only shown, as in a widget's table (Figma `119:22`): no chevron and nothing to press. */
export const ShownOnly: Story = {
  name: "Shown only",
  args: {
    label: "Sections",
    type: "number",
    onSort: undefined,
    onHide: undefined,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("columnheader")).toHaveTextContent("Sections")
    await expect(canvas.queryByRole("button")).toBeNull()
  },
}
