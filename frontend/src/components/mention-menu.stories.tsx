import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { MentionMenu } from "./mention-menu"

const meta = {
  title: "Studio/Agent/Chat/MentionMenu",
  component: MentionMenu,
  decorators: [
    (Story) => (
      <div className="relative mt-60 w-96">
        <Story />
      </div>
    ),
  ],
  args: {
    id: "menu",
    query: "har",
    active: "p-1",
    onPoint: fn(),
    onPick: fn(),
    groups: [
      {
        name: "Pipelines",
        options: [
          {
            key: "p-1",
            icon: "branch",
            label: "Harlow trunk",
            meta: "12 sections",
            pick: { name: "Harlow trunk", item: 1 },
          },
        ],
      },
      {
        name: "Sections",
        options: [
          {
            key: "s-1",
            icon: "section",
            label: "Harlow to Tolland junction, by the old compressor station",
            meta: "S-0151",
            pick: { name: "Harlow to Tolland", item: 2 },
          },
        ],
      },
    ],
  },
} satisfies Meta<typeof MentionMenu>

export default meta
type Story = StoryObj<typeof meta>

export const Found: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("option", { name: /Tolland/ }))
    await expect(args.onPick).toHaveBeenCalledWith(
      expect.objectContaining({ key: "s-1" })
    )
  },
}

export const NothingFound: Story = {
  args: { groups: [], query: "zz", active: undefined },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("listbox")).toBeNull()
  },
}
