import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor, within } from "storybook/test"

import { ChatsMenu } from "./chats-menu"

/** The person's chats, opened from the title in the Agent panel's head. Invented words. */
const meta = {
  title: "Agent/ChatsMenu",
  component: ChatsMenu,
  parameters: { width: "chat" },
  args: {
    title: "Who owned Pell Creek to Orrin?",
    current: "c-1",
    chats: [
      {
        id: "c-1",
        title: null,
        firstWords: "Who owned Pell Creek to Orrin?",
        askedAt: "2026-12-26T10:00:00Z",
        working: false,
      },
      {
        id: "c-2",
        title: "Diameters in the north",
        firstWords: "Which sections have no diameter?",
        askedAt: "2026-12-20T10:00:00Z",
        working: true,
      },
    ],
    onLook: fn(),
    onOpen: fn(),
    onRename: fn(() => Promise.resolve(true)),
    onDelete: fn(() => Promise.resolve(true)),
    waitingIn: fn(() => Promise.resolve(2)),
  },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: args.title }))
    await waitFor(() =>
      expect(screen.getByRole("dialog", { name: "Your chats" })).toBeVisible()
    )
  },
} satisfies Meta<typeof ChatsMenu>

export default meta
type Story = StoryObj<typeof meta>

const menu = () => within(screen.getByRole("dialog", { name: "Your chats" }))

/** Two chats: the open one marked, the other still being answered. */
export const Listed: Story = {
  play: async (context) => {
    await meta.play(context)
    await expect(context.args.onLook).toHaveBeenCalled()
    await expect(
      menu().getByRole("button", { current: true })
    ).toHaveAccessibleName(/Who owned Pell Creek to Orrin\?.*26 Dec 2026/)
    await context.userEvent.click(
      menu().getByRole("button", {
        name: /^Diameters in the north.*Working on an answer/,
      })
    )
    await expect(context.args.onOpen).toHaveBeenCalledWith("c-2")
  },
}

/** The open chat, pressed, only closes the menu. */
export const OpenOne: Story = {
  name: "The open one",
  play: async (context) => {
    await meta.play(context)
    await context.userEvent.click(menu().getByRole("button", { current: true }))
    await expect(context.args.onOpen).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  },
}

/** A name is typed in the row's place. */
export const Renaming: Story = {
  play: async (context) => {
    await meta.play(context)
    const { userEvent, args } = context
    await userEvent.click(
      menu().getByRole("button", { name: "Rename Diameters in the north" })
    )
    const box = menu().getByRole("textbox", { name: "Name of the chat" })
    await expect(box).toHaveValue("Diameters in the north")
    // The name is selected and the cursor is in it: typing replaces it.
    await expect(box).toHaveFocus()
    await userEvent.keyboard("North, by size{Enter}")
    await expect(args.onRename).toHaveBeenCalledWith("c-2", "North, by size")
    await waitFor(() => expect(menu().queryByRole("textbox")).toBeNull())
  },
}

/** Esc leaves the name as it was, and the menu open. */
export const RenamingLeft: Story = {
  name: "Renaming, left",
  play: async (context) => {
    await meta.play(context)
    await context.userEvent.click(
      menu().getByRole("button", { name: "Rename Diameters in the north" })
    )
    await context.userEvent.type(
      menu().getByRole("textbox"),
      "Something else{Escape}"
    )
    await expect(menu().queryByRole("textbox")).toBeNull()
    await expect(context.args.onRename).not.toHaveBeenCalled()
  },
}

/** A name that could not be saved stays in the box, with why. */
export const RenamingFailed: Story = {
  name: "Renaming, not saved",
  args: { onRename: fn(() => Promise.resolve(false)) },
  play: async (context) => {
    await meta.play(context)
    await context.userEvent.click(
      menu().getByRole("button", { name: "Rename Diameters in the north" })
    )
    await context.userEvent.type(menu().getByRole("textbox"), " now{Enter}")
    await expect(await menu().findByRole("alert")).toHaveTextContent(
      "The name could not be saved. Try again."
    )
  },
}

/** Deleting asks first: what is lost, what stops and what still waits. */
export const Deleting: Story = {
  play: async (context) => {
    await meta.play(context)
    await context.userEvent.click(
      menu().getByRole("button", { name: "Delete Diameters in the north" })
    )
    const row = within(
      menu().getByRole("article", { name: "Delete “Diameters in the north”?" })
    )
    await expect(
      await row.findByText(/still working.*2 cards in it still wait for you/)
    ).toBeVisible()
    await expect(context.args.onDelete).not.toHaveBeenCalled()
    await context.userEvent.click(row.getByRole("button", { name: "Delete" }))
    await expect(context.args.onDelete).toHaveBeenCalledWith("c-2")
  },
}

/** A chat that could not be deleted is still there, with why. */
export const DeletingFailed: Story = {
  name: "Deleting, not done",
  args: { onDelete: fn(() => Promise.resolve(false)) },
  play: async (context) => {
    await meta.play(context)
    await context.userEvent.click(
      menu().getByRole("button", { name: "Delete Diameters in the north" })
    )
    await context.userEvent.click(
      menu().getByRole("button", { name: "Delete" })
    )
    await expect(await menu().findByRole("alert")).toHaveTextContent(
      "The chat could not be deleted. Nothing was changed."
    )
    await context.userEvent.click(
      menu().getByRole("button", { name: "Cancel" })
    )
    await expect(menu().queryByRole("article")).toBeNull()
  },
}

/** Nothing was asked yet. */
export const Empty: Story = {
  args: { title: "New chat", chats: [], current: "c-9" },
}

/** While the chats are read. */
export const Reading: Story = { args: { chats: null } }

/** The chats could not be read, not even once. */
export const NotRead: Story = {
  name: "Not read",
  args: { failed: true, chats: null },
}

/** They could not be read again: the ones read before stay. */
export const NotReadAgain: Story = {
  name: "Not read again",
  args: { failed: true },
  play: async (context) => {
    await meta.play(context)
    await expect(menu().getByRole("alert")).toBeVisible()
    await expect(menu().getByRole("button", { current: true })).toBeVisible()
  },
}
