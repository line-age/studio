import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { AgentHeader } from "./agent-header"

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

/** With the person's chats: Chats goes back to the list of them. */
export const WithChats: Story = {
  name: "With chats",
  args: { onChats: fn() },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Chats" }))
    await expect(args.onChats).toHaveBeenCalledOnce()
  },
}

/** Over the list of chats: no title. */
export const OverTheList: Story = {
  name: "Over the list",
  args: { title: undefined },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Chats" })).toBeVisible()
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
