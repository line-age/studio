import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { TaggedWords } from "./tagged-words"
import { YourMessage } from "./your-message"

const meta = {
  title: "Studio/Agent/Chat/TaggedWords",
  component: TaggedWords,
  parameters: { width: "chat" },
  render: (args) => (
    <div className="flex flex-col">
      <YourMessage>
        <TaggedWords {...args} />
      </YourMessage>
    </div>
  ),
  args: {
    words: "Is Harlow trunk older than Orrin to Tolland?",
    tags: [
      { start: 3, end: 15, kind: "pipeline", ids: ["p-1"] },
      { start: 27, end: 43, kind: "section", ids: ["s-1"] },
    ],
  },
} satisfies Meta<typeof TaggedWords>

export default meta
type Story = StoryObj<typeof meta>

export const TwoThings: Story = {
  play: async ({ canvasElement }) => {
    await expect(
      [...canvasElement.querySelectorAll("[data-tag]")].map(
        (tag) => tag.textContent
      )
    ).toEqual(["Harlow trunk", "Orrin to Tolland"])
  },
}

export const SeveralSections: Story = {
  args: {
    words: "Who owns 3 sections?",
    tags: [{ start: 9, end: 19, kind: "sections", ids: ["s-1", "s-2", "s-3"] }],
  },
}
