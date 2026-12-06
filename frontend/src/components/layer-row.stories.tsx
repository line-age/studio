import type { Meta, StoryObj } from "@storybook/react-vite"
import type { ComponentProps } from "react"
import { expect, fn } from "storybook/test"

import { controlled } from "@/test/controlled"

import { LayerRow } from "./layer-row"
import { LineKey } from "./line-key"

/** One thing drawn on the map, as the map key lists it (Figma `LayerRow`, `80:476`). */
const meta = {
  title: "Parts/LayerRow",
  component: LayerRow,
  args: {
    name: "Dashed",
    meta: "Proposed by a tool",
    label: "proposed paths",
    lineKey: <LineKey kind="dashed" />,
    visible: true,
    onVisibleChange: fn(),
  },
  decorators: [
    // Controlled: the eye pressed stays pressed.
    controlled<ComponentProps<typeof LayerRow>>(
      "onVisibleChange",
      (_current, visible: boolean) => ({ visible })
    ),
    (Story) => (
      <ul>
        <Story />
      </ul>
    ),
  ],
} satisfies Meta<typeof LayerRow>

export default meta
type Story = StoryObj<typeof meta>

/** Shown on the map, with its eye open. */
export const Shown: Story = {}

/** Hidden: the name goes muted and the eye is closed. */
export const Hidden: Story = { args: { visible: false } }

/** A line always drawn has no eye. */
export const AlwaysDrawn: Story = {
  name: "Always drawn",
  args: {
    name: "Solid",
    meta: "Done, Sufficient",
    label: undefined,
    lineKey: <LineKey kind="solid" />,
    visible: undefined,
  },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button")).toBeNull()
  },
}

/** No second line and no key symbol yet. */
export const NameOnly: Story = {
  name: "Name only",
  args: {
    meta: undefined,
    lineKey: undefined,
    name: "Scanned map",
    label: undefined,
  },
}

/** The eye cannot be pressed. */
export const Disabled: Story = {
  args: { disabled: true },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", { name: "Show proposed paths on the map" })
    ).toBeDisabled()
  },
}

/** Pressing the eye hides the layer, and again shows it. */
export const ToggleTheEye: Story = {
  name: "Toggle the eye",
  play: async ({ canvas, userEvent, args }) => {
    const eye = canvas.getByRole("button", {
      name: "Show proposed paths on the map",
    })
    await expect(eye).toHaveAttribute("aria-pressed", "true")
    await userEvent.click(eye)
    await expect(args.onVisibleChange).toHaveBeenLastCalledWith(false)
    await expect(eye).toHaveAttribute("aria-pressed", "false")
    await userEvent.click(eye)
    await expect(args.onVisibleChange).toHaveBeenLastCalledWith(true)
    await expect(eye).toHaveAttribute("aria-pressed", "true")
  },
}
