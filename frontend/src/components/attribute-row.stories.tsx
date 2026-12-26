import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { controlled } from "@/test/controlled"

import { AttributeRow } from "./attribute-row"

/** One fact in Details: label, grey field, quiet word (Figma `8:459`). */
const meta = {
  title: "Parts/AttributeRow",
  component: AttributeRow,
  decorators: [
    (Story) => (
      <div className="w-74 bg-background p-2">
        <Story />
      </div>
    ),
  ],
  args: { label: "Owner", value: "Harlow Gas Company", meta: "2 sources" },
} satisfies Meta<typeof AttributeRow>

export default meta
type Story = StoryObj<typeof meta>

/** A cited value and how many sources cite it. */
export const Value: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Harlow Gas Company")).toBeVisible()
    await expect(canvas.getByText("2 sources")).toBeVisible()
  },
}

/** A value that is a link to another thing (a section's pipeline). */
export const Link: Story = {
  args: {
    label: "Pipeline",
    value: "Calder Valley",
    meta: undefined,
    onLink: fn(),
  },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Calder Valley" }))
    await expect(args.onLink).toHaveBeenCalled()
  },
}

/** Unknown: the orange word, and one blue action. */
export const Unknown: Story = {
  args: { value: null, meta: "Search", tone: "action", onMeta: fn() },
  play: async ({ canvas, userEvent, args }) => {
    await expect(canvas.getByText("Unknown")).toBeVisible()
    await userEvent.click(canvas.getByRole("button", { name: "Search" }))
    await expect(args.onMeta).toHaveBeenCalled()
  },
}

/** Several sections together: their values, and how many have it Unknown. */
export const PartlyUnknown: Story = {
  name: "Partly Unknown",
  args: {
    label: "Diameter",
    value: "12 in, 16 in",
    unknown: "2 of 4 Unknown",
    onEdit: fn(),
    meta: undefined,
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", {
        name: "Diameter: 12 in, 16 in 2 of 4 Unknown",
      })
    ).toBeVisible()
  },
}

/** A proposal waiting on the fact: its word in purple. */
export const Proposed: Story = {
  args: { meta: "1 proposed", tone: "proposed" },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("1 proposed")).toBeVisible()
  },
}

/** A row with claims opens in place; open, its word hides them again. */
export const Open: Story = {
  decorators: [
    controlled<React.ComponentProps<typeof AttributeRow>>("onOpen", (c) => ({
      open: !c.open,
      meta: c.open ? "2 sources" : "Hide · 2 claims",
      tone: c.open ? "muted" : "action",
    })),
  ],
  args: { onOpen: fn() },
  play: async ({ canvas, userEvent }) => {
    const row = canvas.getByRole("button", { name: /^Owner:/ })
    await userEvent.click(row)
    await expect(row).toHaveAttribute("aria-expanded", "true")
    await expect(canvas.getByText("Hide · 2 claims")).toBeVisible()
  },
}

/** A value with one action of its own beside it. */
export const Action: Story = {
  args: {
    label: "Lines",
    value: "Shown",
    meta: "Hide",
    tone: "action",
    onMeta: fn(),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Hide" })).toBeVisible()
  },
}

/** A long value is never cut: it wraps. */
export const LongValue: Story = {
  name: "Long value",
  args: { value: "Harlow Gas Company and the Dunmere Fuel Corporation" },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByText("Harlow Gas Company and the Dunmere Fuel Corporation")
    ).toBeVisible()
  },
}

/**
 * Pointed at, or reached by keyboard: "Find a source" takes the source
 * word's place (the sparkle, "Find a source (F)"); the key F in the row
 * does the same. The play reaches it by Tab, as a pointer cannot be faked.
 */
export const FindASource: Story = {
  name: "Find a source (hover or focus)",
  args: { onFind: fn(), onOpen: fn() },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.tab()
    await expect(canvas.getByRole("button", { name: /^Owner:/ })).toHaveFocus()
    const find = canvas.getByRole("button", {
      name: "Find a source for Owner",
    })
    await expect(find).toBeVisible()
    await expect(canvas.getByText("2 sources")).not.toBeVisible()
    await userEvent.keyboard("f")
    await expect(args.onFind).toHaveBeenCalledTimes(1)
    await userEvent.click(find)
    await expect(args.onFind).toHaveBeenCalledTimes(2)
  },
}

/** A person can change it: a press edits, the source word opens the claims. */
export const Editable: Story = {
  args: { onEdit: fn(), onOpen: fn() },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: /^Owner:/ }))
    await expect(args.onEdit).toHaveBeenCalledOnce()
    await expect(args.onOpen).not.toHaveBeenCalled()
    await userEvent.click(
      canvas.getByRole("button", { name: "Owner, 2 sources" })
    )
    await expect(args.onOpen).toHaveBeenCalledOnce()
  },
}

/** A number with a choice of units: the unit in a box of its own. */
export const WithUnit: Story = {
  name: "With a unit",
  args: {
    label: "Diameter",
    value: "12",
    unit: "in",
    onEdit: fn(),
    onOpen: fn(),
  },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Unit of Diameter: in" })
    )
    await expect(args.onEdit).toHaveBeenCalledWith("unit")
  },
}

/** The sparkle has its room from the start: a long value never wraps on hover. */
export const StaysStill: Story = {
  name: "Stays still",
  args: {
    value: "Marsh Fork Gathering Co.",
    meta: "1 source",
    onEdit: fn(),
    onOpen: fn(),
    onFind: fn(),
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const row = canvasElement.querySelector(".group\\/row")
    const before = row?.getBoundingClientRect().height
    await userEvent.tab()
    await expect(
      canvas.getByRole("button", { name: "Find a source for Owner" })
    ).toBeVisible()
    await expect(row?.getBoundingClientRect().height).toBe(before)
  },
}

/** Search is the sparkle's own act, so the keyboard stops only at the sparkle. */
export const SearchByKeyboard: Story = {
  name: "Search by keyboard",
  args: {
    value: null,
    meta: "Search",
    tone: "action",
    onMeta: fn(),
    onOpen: fn(),
    onFind: fn(),
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab()
    await expect(canvas.getByRole("button", { name: /Unknown/ })).toHaveFocus()
    await userEvent.tab()
    await expect(
      canvas.getByRole("button", { name: /^Find a source for/ })
    ).toHaveFocus()
  },
}
