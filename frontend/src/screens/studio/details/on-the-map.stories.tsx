import type { Meta, StoryObj } from "@storybook/react-vite"
import type { ComponentProps } from "react"
import { expect, fn } from "storybook/test"

import { controlled } from "@/test/controlled"

import { OnTheMap } from "./on-the-map"

type Props = ComponentProps<typeof OnTheMap>

/** A pipeline's "On the map" rows in Details (issue #86, R14). */
const meta = {
  title: "Studio/Right/OnTheMap",
  component: OnTheMap,
  args: {
    color: null,
    onColorChange: fn(),
    label: false,
    onLabelChange: fn(),
    shown: true,
    onShownChange: fn(),
  },
  parameters: { width: "panel-right" },
  decorators: [
    controlled<Props>("onColorChange", (_c, color: string | null) => ({
      color,
    })),
    controlled<Props>("onLabelChange", (_c, label: boolean) => ({ label })),
    controlled<Props>("onShownChange", (_c, shown: boolean) => ({ shown })),
  ],
} satisfies Meta<typeof OnTheMap>

export default meta
type Story = StoryObj<typeof meta>

/** No colour, no label, lines shown: as every pipeline starts. */
export const AsItStarts: Story = { name: "As it starts" }

/** A colour picked from the palette. */
export const Coloured: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("radio", { name: "Teal" }))
    await expect(args.onColorChange).toHaveBeenCalledWith("#0d9488")
    await expect(canvas.getByRole("radio", { name: "Teal" })).toHaveAttribute(
      "aria-checked",
      "true"
    )
  },
}

/** Labelled and hidden. */
export const LabelledAndHidden: Story = {
  name: "Labelled and hidden",
  args: { label: true, shown: false, color: "#92400e" },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Hidden")).toBeVisible()
    await expect(canvas.getByText("Name along the line")).toBeVisible()
  },
}

/** The chosen colour: a ring with a white gap round its circle; a soft ring on keyboard focus. */
export const ChosenAndFocused: Story = {
  name: "Chosen and focused",
  args: { color: "#0d9488" },
  play: async ({ canvas, userEvent }) => {
    // The group's fold button first, then the colours.
    await userEvent.tab()
    await expect(
      canvas.getByRole("button", { name: "On the map" })
    ).toHaveFocus()
    await userEvent.tab()
    await expect(canvas.getByRole("radio", { name: "None" })).toHaveFocus()
    await expect(canvas.getByRole("radio", { name: "Teal" })).toHaveAttribute(
      "aria-checked",
      "true"
    )
  },
}
