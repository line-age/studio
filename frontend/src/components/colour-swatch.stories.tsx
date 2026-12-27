import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { ColourSwatch } from "./colour-swatch"

/** A pipeline's colour as a small circle, beside its name. */
const meta = {
  title: "Inputs/ColourSwatch",
  component: ColourSwatch,
  args: { color: "#0d9488" },
  decorators: [
    (Story) => (
      <span className="flex items-center gap-1.5 type-label text-foreground">
        <Story />
        North line
      </span>
    ),
  ],
} satisfies Meta<typeof ColourSwatch>

export default meta
type Story = StoryObj<typeof meta>

/** The colour the map draws the pipeline in. */
export const Coloured: Story = {
  play: async ({ canvasElement }) => {
    const swatch = canvasElement.querySelector("[aria-hidden]")
    await expect(swatch).toHaveStyle({
      backgroundColor: "rgb(13, 148, 136)",
      width: "10px",
      height: "10px",
    })
  },
}

/** Its pipeline is hidden on the map: the swatch goes to the off colour. */
export const Faint: Story = {
  args: { faint: true },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector("[aria-hidden]")).not.toHaveStyle({
      backgroundColor: "rgb(13, 148, 136)",
    })
  },
}
