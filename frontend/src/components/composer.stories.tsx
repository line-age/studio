import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { Composer } from "./composer"
import type { MentionGroup } from "./mention-menu"

const GROUPS: MentionGroup<unknown>[] = [
  {
    name: "Here now",
    options: [
      {
        key: "selected",
        icon: "tool-select",
        label: "3 sections",
        meta: "selected",
        pick: { name: "3 sections", item: 1 },
      },
    ],
  },
  {
    name: "Pipelines",
    options: [
      {
        key: "p-1",
        icon: "branch",
        label: "Harlow trunk",
        meta: "12 sections",
        pick: { name: "Harlow trunk", item: 2 },
      },
    ],
  },
  {
    name: "Sections",
    options: [
      {
        key: "s-1",
        icon: "section",
        label: "Harlow to Tolland",
        meta: "S-0151",
        pick: { name: "Harlow to Tolland", item: 3 },
      },
    ],
  },
]

/**
 * The Agent's message box (Figma Composer `8:919`). All words are invented.
 */
const meta = {
  title: "Studio/Agent/Chat/Composer",
  component: Composer,
  decorators: [
    (Story) => (
      <div className="w-104">
        <Story />
      </div>
    ),
  ],
  args: {
    placeholder: "Ask about anything on screen. Type @ to add it.",
    onSend: fn(),
    mentions: () => GROUPS,
  },
} satisfies Meta<typeof Composer>

export default meta
type Story = StoryObj<typeof meta>

/** Empty, with nothing to suggest: the plain placeholder. */
export const Empty: Story = {}

/** A message sends on Enter. */
export const Sends: Story = {
  play: async ({ canvas, userEvent, args }) => {
    const box = canvas.getByRole("textbox", { name: "Message to the Agent" })
    await userEvent.type(box, "Who owned it?{Enter}")
    await expect(args.onSend).toHaveBeenCalledWith("Who owned it?", [])
    await expect(box).toHaveValue("")
  },
}

/** While the Agent works, send is Stop. */
export const Working: Story = {
  args: { onStop: fn() },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Stop" }))
    await expect(args.onStop).toHaveBeenCalled()
  },
}

/** While the screen loads: the box is drawn where it will be, and off. */
export const Disabled: Story = {
  args: { disabled: true, onSend: undefined },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("textbox", { name: "Message to the Agent" })
    ).toBeDisabled()
    await expect(canvas.getByRole("button", { name: "Send" })).toBeDisabled()
  },
}

export const Mentioning: Story = {
  decorators: [
    (Story) => (
      <div className="pt-64">
        <Story />
      </div>
    ),
  ],
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole("textbox"), "Is @")
    await expect(canvas.getAllByRole("option")).toHaveLength(3)
  },
}

export const Tagged: Story = {
  args: {
    draft: {
      text: "Is @Harlow trunk older than @Harlow to Tolland, and by how much?",
      tags: [
        { start: 3, end: 16, item: 2 },
        { start: 28, end: 46, item: 3 },
      ],
      nonce: 1,
    },
  },
  play: async ({ canvasElement }) => {
    const box = canvasElement.querySelector("textarea")
    const behind = canvasElement.querySelector("[data-tag]")?.parentElement
    await expect(behind?.getBoundingClientRect().height).toBe(
      box?.getBoundingClientRect().height
    )
  },
}
