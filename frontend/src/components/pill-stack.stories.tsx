import { useState } from "react"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, waitFor } from "storybook/test"

import { PillStack } from "./pill-stack"
import { ReferencePill } from "./reference-pill"

const NAMES = [
  "Alder to Birch",
  "Birch to Orrin",
  "Harlow to Pell Creek",
  "Orrin to Tolland",
  "Tolland to Pell Creek",
  "Calder Valley to Orrin",
  "Pell Creek to Harlow",
  "Fir to Gale",
]

const pillsOf = (names: readonly string[]) =>
  names.map((name) => ({
    key: name,
    pill: <ReferencePill icon="section" name={name} onRemove={() => {}} />,
  }))

const meta = {
  title: "Agent/PillStack",
  component: PillStack,
  decorators: [
    (Story) => (
      <div className="w-96">
        <Story />
      </div>
    ),
  ],
  args: { pills: pillsOf(NAMES) },
} satisfies Meta<typeof PillStack>

export default meta
type Story = StoryObj<typeof meta>

const rowsOf = (canvasElement: HTMLElement) =>
  new Set(
    [...canvasElement.querySelectorAll("button")]
      .filter((b) => b.checkVisibility({ visibilityProperty: true }))
      .map((b) => {
        const r = b.getBoundingClientRect()
        return Math.round((r.top + r.bottom) / 20)
      })
  ).size

export const Fits: Story = {
  args: { pills: pillsOf(NAMES.slice(0, 3)) },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button", { name: /more$/ })).toBeNull()
    await expect(canvas.getAllByRole("button")).toHaveLength(3)
  },
}

export const Folded: Story = {
  play: async ({ canvas, canvasElement }) => {
    const more = await canvas.findByRole("button", { name: /^\+\d more$/ })
    const hidden = Number(more.textContent?.match(/\d/)?.[0])
    await expect(more).toHaveAttribute("aria-expanded", "false")
    await expect(
      canvas.getAllByRole("button", { name: /^Remove/ })
    ).toHaveLength(NAMES.length - hidden)
    await expect(rowsOf(canvasElement)).toBe(2)
  },
}

export const Open: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: /more$/ }))
    const less = canvas.getByRole("button", { name: "Show less" })
    await expect(less).toHaveFocus()
    await expect(
      canvas.getAllByRole("button", { name: /^Remove/ })
    ).toHaveLength(NAMES.length)
  },
}

export const FoldedAgain: Story = {
  play: async ({ canvas, userEvent, context }) => {
    await Open.play?.(context)
    await userEvent.click(canvas.getByRole("button", { name: "Show less" }))
    await waitFor(() =>
      expect(canvas.getByRole("button", { name: /more$/ })).toHaveFocus()
    )
  },
}

export const FitsOnceSomeAreGone: Story = {
  render: function Removing() {
    const [names, setNames] = useState(NAMES)
    return (
      <PillStack
        pills={names.map((name) => ({
          key: name,
          pill: (
            <ReferencePill
              icon="section"
              name={name}
              onRemove={() => setNames(names.filter((n) => n !== name))}
            />
          ),
        }))}
      />
    )
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: /more$/ }))
    for (const name of NAMES.slice(0, 5))
      await userEvent.click(
        canvas.getByRole("button", { name: `Remove ${name}` })
      )
    await expect(canvas.queryByRole("button", { name: "Show less" })).toBeNull()
    await expect(canvas.getAllByRole("button")).toHaveLength(3)
  },
}

export const FoldsWhenNarrowed: Story = {
  args: { pills: pillsOf(NAMES.slice(0, 4)) },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.queryByRole("button", { name: /more$/ })).toBeNull()
    const box = canvasElement.querySelector<HTMLElement>(".w-96")
    if (box) box.style.width = "200px"
    await expect(
      await canvas.findByRole("button", { name: /more$/ })
    ).toBeVisible()
    await waitFor(() => expect(rowsOf(canvasElement)).toBe(2))
  },
}

export const Sent: Story = {
  args: {
    className: "justify-end",
    pills: NAMES.map((name) => ({
      key: name,
      pill: <ReferencePill icon="section" name={name} />,
    })),
  },
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByRole("button", { name: /more$/ })
    ).toBeVisible()
  },
}
