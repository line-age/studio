import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor } from "storybook/test"

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "./select"

/** shadcn's Select, base-nova (Figma `Select`, `58:197`). */
const meta = {
  title: "Inputs/Select",
  component: Select,
  args: { onValueChange: fn() },
  parameters: { width: "fit" },
} satisfies Meta<typeof Select>

export default meta
type Story = StoryObj<typeof meta>

const UNITS = [
  { value: "in", label: "Inches" },
  { value: "mm", label: "Millimetres" },
]

function Units(args: Story["args"] & { size?: "sm" | "default" }) {
  const { size, ...rest } = args ?? {}
  return (
    <Select items={UNITS} {...rest}>
      <SelectTrigger aria-label="Unit" size={size} className="w-36">
        <SelectValue placeholder="Unit" />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {UNITS.map((unit) => (
            <SelectItem key={unit.value} value={unit.value}>
              {unit.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

/** Nothing chosen: the placeholder. */
export const Placeholder: Story = {
  render: (args) => <Units {...args} />,
}

/** A value chosen. */
export const Chosen: Story = {
  args: { defaultValue: "in" },
  render: (args) => <Units {...args} />,
}

/** Reached by keyboard: the same blue edge as an Input. */
export const Focused: Story = {
  render: (args) => <Units {...args} />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab()
    const trigger = canvas.getByRole("combobox")
    await expect(trigger).toHaveFocus()
    await waitFor(() =>
      expect(getComputedStyle(trigger).borderTopColor).toBe("rgb(36, 99, 223)")
    )
  },
}

/** The small size. */
export const Small: Story = {
  args: { defaultValue: "in" },
  render: (args) => <Units {...args} size="sm" />,
}

/** Open, then a choice: the list closes and the value shows. */
export const Choosing: Story = {
  render: (args) => <Units {...args} />,
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("combobox", { name: "Unit" }))
    await userEvent.click(
      await screen.findByRole("option", { name: "Millimetres" })
    )
    await expect(args.onValueChange).toHaveBeenCalled()
    await expect(
      canvas.getByRole("combobox", { name: "Unit" })
    ).toHaveTextContent("Millimetres")
    // Base UI's focus guards stay a moment while the list closes; axe runs
    // after the story, so wait for the list to be gone.
    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull())
  },
}

/** Open, with a group label and a separator. */
export const OpenWithGroups: Story = {
  name: "Open, with groups",
  render: (args) => (
    <Select {...args}>
      <SelectTrigger aria-label="Network" className="w-44">
        <SelectValue placeholder="Network" />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectLabel>Pipelines</SelectLabel>
          <SelectItem value="gas">Natural gas</SelectItem>
          <SelectItem value="oil">Oil</SelectItem>
        </SelectGroup>
        <SelectSeparator />
        <SelectGroup>
          <SelectLabel>Lines</SelectLabel>
          <SelectItem value="power">Electricity</SelectItem>
        </SelectGroup>
      </SelectContent>
    </Select>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("combobox", { name: "Network" }))
    await expect(
      await screen.findByRole("option", { name: "Electricity" })
    ).toBeVisible()
  },
}

/** Marked invalid. */
export const Invalid: Story = {
  render: (args) => (
    <Select items={UNITS} {...args}>
      <SelectTrigger aria-label="Unit" aria-invalid className="w-36">
        <SelectValue placeholder="Unit" />
      </SelectTrigger>
      <SelectContent>
        {UNITS.map((unit) => (
          <SelectItem key={unit.value} value={unit.value}>
            {unit.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  ),
}

/** Disabled. */
export const Disabled: Story = {
  args: { defaultValue: "in", disabled: true },
  render: (args) => <Units {...args} />,
}
