import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import type { WidgetBlock } from "@/data/agent/widget-spec"

import { FILTER } from "@/test/widget-examples"
import { ConditionsBlock } from "./conditions-block"

const block = FILTER.blocks[0] as Extract<WidgetBlock, { kind: "conditions" }>

/** A filter's conditions, removable, with how many pass. Inside a widget's body; invented data. */
const meta = {
  title: "Studio/Agent/Widgets/Blocks/Conditions",
  component: ConditionsBlock,
  parameters: { width: "chat" },
  args: { block, onRemove: fn(), onAdd: fn() },
} satisfies Meta<typeof ConditionsBlock>

export default meta
type Story = StoryObj<typeof meta>

/** As the redesign file draws it. */
export const Default: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", {
        name: "Remove Place crosses Arkansas River",
      })
    )
    await expect(args.onRemove).toHaveBeenCalledWith(1)
  },
}

/** Read again later: no remove, no add; an empty set draws no bar width. */
export const ReadOnlyNothingPasses: Story = {
  name: "Read only, nothing passes",
  args: {
    block: { ...block, shown: 0, of: 0, note: undefined },
    onRemove: undefined,
    onAdd: undefined,
  },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button")).toBeNull()
    await expect(canvas.getByText("0 sections")).toBeVisible()
  },
}

/**
 * Sections whose value is Unknown are left out, and the band says how many;
 * the switch keeps them in (Figma `121:246`, the second widget).
 */
export const UnknownLeftOut: Story = {
  name: "Unknown, left out",
  args: {
    block: {
      ...block,
      conditions: [
        { fact: "First seen", comparison: "before", value: "1940" },
        { fact: "Diameter", comparison: "at least", value: "16 in" },
      ],
      shown: 96,
      note: "2,140 km as drawn · all of these",
      unknown: "left out",
    },
    unknownNote: { fact: "Diameter", count: 1480 },
    onUnknown: fn(),
  },
  play: async ({ canvas, userEvent, args }) => {
    await expect(
      canvas.getByText(/They are left out: a filter never guesses/)
    ).toBeVisible()
    const keep = canvas.getByRole("switch", {
      name: "Keep sections with Unknown diameter",
    })
    await expect(keep).not.toBeChecked()
    await userEvent.click(keep)
    await expect(args.onUnknown).toHaveBeenCalledWith(true)
  },
}

/** Kept in: the switch is on and the band says so. */
export const UnknownKept: Story = {
  name: "Unknown, kept in",
  args: {
    ...UnknownLeftOut.args,
    block: { ...block, unknown: "kept" },
    unknownNote: { fact: "Diameter", count: 1480 },
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("switch", {
        name: "Keep sections with Unknown diameter",
      })
    ).toBeChecked()
    await expect(canvas.getByText(/They are kept in/)).toBeVisible()
  },
}

/** A condition with no value to show: no value chip, still removable. */
export const NoValue: Story = {
  name: "A condition with no value",
  args: {
    block: {
      ...block,
      conditions: [
        {
          fact: "A section",
          comparison: "has a claim waiting for review",
          value: "",
        },
      ],
    },
  },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", {
        name: "Remove A section has a claim waiting for review",
      })
    )
    await expect(args.onRemove).toHaveBeenCalledWith(0)
  },
}
