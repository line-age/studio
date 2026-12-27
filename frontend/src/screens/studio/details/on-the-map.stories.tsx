import type { Meta, StoryObj } from "@storybook/react-vite"
import type { ComponentProps } from "react"
import { expect, fn, screen, waitFor } from "storybook/test"

import { controlled } from "@/test/controlled"

import { OnTheMap } from "./on-the-map"

type Props = ComponentProps<typeof OnTheMap>

/** A pipeline's Style rows in Details (issue #86, R14). */
const meta = {
  title: "Studio/Details/OnTheMap",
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
    await userEvent.click(canvas.getByRole("radio", { name: "Aqua" }))
    await expect(args.onColorChange).toHaveBeenCalledWith("#0891a5")
    await expect(canvas.getByRole("radio", { name: "Aqua" })).toHaveAttribute(
      "aria-checked",
      "true"
    )
  },
}

/** Labelled and hidden. */
export const LabelledAndHidden: Story = {
  name: "Labelled and hidden",
  args: { label: true, shown: false, color: "#6f4a22" },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("switch", { name: "Show line" })
    ).not.toBeChecked()
    await expect(
      canvas.getByRole("switch", { name: "Show name" })
    ).toBeChecked()
  },
}

/** The chosen colour: a ring with a white gap round its circle; a soft ring on keyboard focus. */
export const ChosenAndFocused: Story = {
  name: "Chosen and focused",
  args: { color: "#0891a5" },
  play: async ({ canvas, userEvent }) => {
    // The group's fold button first, then the colours.
    await userEvent.tab()
    await expect(canvas.getByRole("button", { name: "Style" })).toHaveFocus()
    await userEvent.tab()
    await expect(canvas.getByRole("radio", { name: "None" })).toHaveFocus()
    await expect(canvas.getByRole("radio", { name: "Aqua" })).toHaveAttribute(
      "aria-checked",
      "true"
    )
  },
}

/** A colour of one's own, close to one that already means something: said, never refused. */
export const YourOwn: Story = {
  name: "Your own colour",
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Your own colour" })
    )
    const code = await screen.findByRole("textbox", { name: "Colour code" })
    await userEvent.clear(code)
    await userEvent.type(code, "#2f6be0")
    await expect(args.onColorChange).toHaveBeenLastCalledWith("#2f6be0")
    const note = await screen.findByText(
      "Close to the blue of a selected line. You can still use it."
    )
    // The pop-up fades in, so nothing in its first frame can be seen yet.
    await waitFor(() => expect(note).toBeVisible())
    await expect(
      canvas.getByRole("button", { name: "Your own colour: #2f6be0" })
    ).toBeVisible()
  },
}
