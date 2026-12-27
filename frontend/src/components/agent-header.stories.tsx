import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { AgentHeader } from "./agent-header"
import { ChatsMenu } from "./chats-menu"

/** The Agent panel's head (Figma AgentHeader, `8:787`). Invented words. */
const meta = {
  title: "Studio/Agent/Chat/AgentHeader",
  component: AgentHeader,
  parameters: { width: "chat" },
  args: {
    title: "Diameter of Pell Creek to Orrin",
    onNewChat: fn(),
    onCollapse: fn(),
  },
} satisfies Meta<typeof AgentHeader>

export default meta
type Story = StoryObj<typeof meta>

/** A chat with a title, a new chat and collapse. */
export const Default: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: "New chat" }))
    await expect(args.onNewChat).toHaveBeenCalledOnce()
    await userEvent.click(
      canvas.getByRole("button", { name: "Close the Agent" })
    )
    await expect(args.onCollapse).toHaveBeenCalledOnce()
  },
}

/** With the person's chats: the title is what opens them. */
export const WithChats: Story = {
  name: "With chats",
  args: {
    menu: (
      <ChatsMenu
        title="Diameter of Pell Creek to Orrin"
        chats={[]}
        current={null}
        onLook={fn()}
        onOpen={fn()}
        onRename={fn()}
        onDelete={fn()}
        waitingIn={fn()}
      />
    ),
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("heading", { name: "Diameter of Pell Creek to Orrin" })
    ).toBeVisible()
    await expect(
      canvas.getByRole("button", { name: "Diameter of Pell Creek to Orrin" })
    ).toHaveAttribute("aria-expanded", "false")
  },
}

/** An empty chat: nothing to start again from. */
export const NewChat: Story = {
  name: "New chat",
  args: { title: "New chat", onNewChat: undefined },
}

/** A long title is cut. */
export const LongTitle: Story = {
  name: "Long title",
  args: {
    title:
      "Which sections first seen on the 1937 map have no owner and run through two states",
  },
}

/** While the chat is read: its title pulses where it will be; no heading yet. */
export const Loading: Story = {
  args: { title: null, onNewChat: undefined },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("heading")).toBeNull()
    await expect(
      canvas.getByRole("button", { name: "Close the Agent" })
    ).toBeVisible()
  },
}
