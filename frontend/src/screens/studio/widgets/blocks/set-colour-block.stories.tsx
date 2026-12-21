import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import type { LineColour, WidgetBlock } from "@/data/agent/widget-spec"
import { controlled } from "@/test/controlled"

import { COLOUR_A_SET } from "@/test/widget-examples"
import { SetColourBlock } from "./set-colour-block"

const block = COLOUR_A_SET.blocks[0] as Extract<
  WidgetBlock,
  { kind: "set-colour" }
>

/**
 * One set in a colour of its own (Figma `121:185`). Inside the Colour a set
 * widget's body; invented data.
 */
const meta = {
  title: "Studio/Agent/Widgets/Blocks/SetColour",
  component: SetColourBlock,
  parameters: { width: "chat" },
  args: { block, onColour: fn(), onFade: fn() },
  decorators: [
    controlled("onColour", (args, colour: LineColour) => ({
      block: { ...args.block, colour },
    })),
  ],
} satisfies Meta<typeof SetColourBlock>

export default meta
type Story = StoryObj<typeof meta>

/** As the redesign file draws it: the six line colours, Rose ringed, faded. */
export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("radio")).toHaveLength(6)
    await expect(canvas.getByRole("radio", { name: "Rose" })).toBeChecked()
    await expect(
      canvas.getByRole("switch", { name: "Fade every other line" })
    ).toBeChecked()
  },
}

/** A dot picked: the set is drawn in it at once, and it is ringed. */
export const PickADot: Story = {
  name: "Pick a dot",
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("radio", { name: "Moss" }))
    await expect(args.onColour).toHaveBeenCalledWith("moss")
    await expect(canvas.getByRole("radio", { name: "Moss" })).toBeChecked()
  },
}

/** Fading turned off. */
export const ToggleFade: Story = {
  name: "Toggle fade",
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("switch", { name: "Fade every other line" })
    )
    await expect(args.onFade).toHaveBeenCalledWith(false)
  },
}

/** A colour named by word (red): drawn as asked and offered first, beside the six. */
export const NamedByWord: Story = {
  name: "Colour named by word",
  args: { block: { ...block, colour: "red", fade: false } },
  play: async ({ canvas }) => {
    const dots = canvas.getAllByRole("radio")
    await expect(dots).toHaveLength(7)
    await expect(dots[0]).toHaveAccessibleName("Red")
    await expect(dots[0]).toBeChecked()
  },
}
