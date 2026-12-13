import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import type { FilterRow } from "@/data/derive"
import { controlled } from "@/test/controlled"

import { FilterLine } from "./filter-row"

type Args = Parameters<typeof FilterLine>[0]

const owner = {
  key: "owner",
  label: "Owner",
  type: "text",
  plural: "owners",
} as const
const size = {
  key: "size",
  label: "Diameter", // words: an invented story's fact
  type: "number",
  plural: "sizes",
} as const

const row = (more: Partial<FilterRow>): FilterRow => ({
  fact: "owner",
  comparison: "any-of",
  values: [],
  low: null,
  high: null,
  inAnyGroup: false,
  from: "person",
  ...more,
})

/** One condition of the filter (Figma FilterRow, `13:1253`). */
const meta = {
  title: "Studio/Table/FilterRow",
  component: FilterLine,
  parameters: { width: "chat-wide" },
  decorators: [
    controlled<Args>("onChange", (_, next: FilterRow) => ({ row: next })),
  ],
  args: {
    lead: "Where",
    row: row({ values: ["Harlow Gas Co."] }),
    fact: owner,
    facts: [owner, size],
    values: {
      options: [{ value: "Harlow Gas Co.", label: "Harlow Gas Co.", count: 6 }],
      unknown: 2,
    },
    labelOf: (value: string) => value,
    onChange: fn(),
    onRemove: fn(),
  },
} satisfies Meta<typeof FilterLine>

export default meta
type Story = StoryObj<typeof meta>

/** Whole: it applies. The cross takes it off. */
export const Whole: Story = {
  play: async ({ canvas, args, userEvent }) => {
    await expect(canvas.queryByText("Not applied yet")).toBeNull()
    await userEvent.click(
      canvas.getByRole("button", { name: "Remove the Owner filter" })
    )
    await expect(args.onRemove).toHaveBeenCalled()
  },
}

/** No value yet: it says it is not applied. */
export const NotAppliedYet: Story = {
  name: "Not applied yet",
  args: { row: row({}) },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Not applied yet")).toBeVisible()
  },
}

/** A number typed: Diameter between two values. */
export const Numbers: Story = {
  args: {
    lead: "And",
    fact: size,
    row: row({ fact: "size", comparison: "between", low: 8 }),
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(
      canvas.getByRole("spinbutton", { name: "Diameter to" }),
      "4"
    )
    await expect(canvas.getByText("From is after To")).toBeVisible()
  },
}

/** Made by the Agent: the purple mark. */
export const FromTheAgent: Story = {
  name: "From the Agent",
  args: { row: row({ values: ["Harlow Gas Co."], from: "agent" }) },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("from the Agent")).toBeVisible()
  },
}
