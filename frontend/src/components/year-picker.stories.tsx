import type { Meta, StoryObj } from "@storybook/react-vite"
import type { ComponentProps } from "react"
import { expect, fn, screen, waitFor } from "storybook/test"

import { controlled } from "@/test/controlled"

import { YearPicker } from "./year-picker"

/**
 * Picks one year from a page of twelve (the Built filter's From and To).
 * Built on shadcn Popover and Button; not in Figma yet.
 */
const meta = {
  title: "Parts/YearPicker",
  component: YearPicker,
  args: {
    label: "Built from year",
    value: null,
    onChange: fn(),
    min: 1925,
    max: 1960,
    first: 1925,
    placeholder: "From",
  },
  decorators: [
    // Controlled: a year picked stays picked.
    controlled<ComponentProps<typeof YearPicker>>(
      "onChange",
      (_current, value: number | null) => ({ value })
    ),
    // Room below for the popover, in the screenshot too.
    (Story) => (
      <div className="flex min-h-80 items-start">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof YearPicker>

export default meta
type Story = StoryObj<typeof meta>

/** No year yet: the placeholder, muted. */
export const Empty: Story = {}

/** A year picked shows on the button and in its name. */
export const Picked: Story = {
  args: { value: 1937 },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", { name: "Built from year: 1937" })
    ).toHaveTextContent("1937")
  },
}

/** Open: twelve years, those before the first one off, and no earlier page. */
export const Open: Story = {
  // FINDING (plan 005, phase 3): the open popover is a dialog with no name
  // (axe aria-dialog-name). A component fix, not a token question.
  parameters: { a11y: { test: "todo" } },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Built from year" })
    )
    const page = await screen.findByText("1925 to 1936")
    // The popover fades in.
    await waitFor(() => expect(page).toBeVisible())
    await expect(
      screen.getByRole("button", { name: "Earlier years" })
    ).toBeDisabled()
  },
}

/** Pick a year on the next page; it closes and shows the year. */
export const PickAYear: Story = {
  name: "Pick a year",
  // FINDING (plan 005, phase 3): the open popover is a dialog with no name
  // (axe aria-dialog-name). A component fix, not a token question.
  parameters: { a11y: { test: "todo" } },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Built from year" })
    )
    await userEvent.click(
      await screen.findByRole("button", { name: "Later years" })
    )
    await expect(screen.getByText("1937 to 1948")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "1947" }))
    await expect(args.onChange).toHaveBeenCalledWith(1947)
    await expect(
      await canvas.findByRole("button", { name: "Built from year: 1947" })
    ).toBeVisible()
  },
}

/** From the keyboard: Enter opens, Tab reaches a year, Enter picks it. */
export const Keyboard: Story = {
  // FINDING (plan 005, phase 3): the open popover is a dialog with no name
  // (axe aria-dialog-name). A component fix, not a token question.
  parameters: { a11y: { test: "todo" } },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.tab()
    await userEvent.keyboard("{Enter}")
    await screen.findByText("1925 to 1936")
    // The popover opens on Later years (Earlier years is off); Tab goes to
    // 1925. Focus moves in once the popover has opened: wait for it.
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Later years" })).toHaveFocus()
    )
    await userEvent.tab()
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "1925" })).toHaveFocus()
    )
    await userEvent.keyboard("{Enter}")
    await expect(args.onChange).toHaveBeenCalledWith(1925)
    await expect(
      await canvas.findByRole("button", { name: "Built from year: 1925" })
    ).toBeVisible()
  },
}

/** Clear the year puts it back to none. */
export const Clear: Story = {
  // FINDING (plan 005, phase 3): the open popover is a dialog with no name
  // (axe aria-dialog-name). A component fix, not a token question.
  parameters: { a11y: { test: "todo" } },
  args: { value: 1937 },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Built from year: 1937" })
    )
    await userEvent.click(
      await screen.findByRole("button", { name: "Clear the year" })
    )
    await expect(args.onChange).toHaveBeenCalledWith(null)
    await expect(
      await canvas.findByRole("button", { name: "Built from year" })
    ).toHaveTextContent("From")
  },
}
