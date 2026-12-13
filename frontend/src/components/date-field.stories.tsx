import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor } from "storybook/test"

import { controlled } from "@/test/controlled"

import { DateField } from "./date-field"

/**
 * A date as exact as its source: a day, a month or a year (Figma DateField,
 * `21:2458`). The calendar opens under it.
 */
const meta = {
  title: "Controls/DateField",
  component: DateField,
  args: { id: "first-seen", value: "", isMixed: false, onChange: fn() },
  decorators: [
    controlled("onChange", (_, next: string) => ({ value: next })),
    (Story) => (
      <label className="flex flex-col gap-1 type-label">
        First seen
        <Story />
      </label>
    ),
  ],
  parameters: { width: "fit" },
} satisfies Meta<typeof DateField>

export default meta
type Story = StoryObj<typeof meta>

/** Empty: nothing known yet. */
export const Empty: Story = {}

/** A day. */
export const Day: Story = { args: { value: "31 May 1947" } }

/** A year only: as exact as a map edition. */
export const YearOnly: Story = {
  name: "Year only",
  args: { value: "1947" },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: /First seen/ }))
    await userEvent.click(await screen.findByRole("combobox", { name: "Year" }))
    await userEvent.click(await screen.findByRole("option", { name: "1950" }))
    await expect(args.onChange).toHaveBeenCalledWith("1950")
    // Picking closes the calendar.
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    await expect(
      canvas.getByRole("button", { name: /First seen/ })
    ).toHaveTextContent("1950")
  },
}

/** Several sections disagree: Mixed in place of a value. */
export const Mixed: Story = { args: { value: "1947", isMixed: true } }

/** Breaks a rule: the rule under it, in red. */
export const Invalid: Story = {
  args: { value: "1931", error: "Last seen cannot be before First seen." },
}

/** Off, as on store where dates cannot be saved yet. */
export const Disabled: Story = { args: { value: "1947", disabled: true } }
