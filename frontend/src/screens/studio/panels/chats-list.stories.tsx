import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test"

import { ChatsList } from "./chats-list"

/** The person's chats, in place of the conversation. Invented words. */
const meta = {
  title: "Studio/Agent/Chat/ChatsList",
  component: ChatsList,
  parameters: { width: "chat" },
  args: {
    chats: [
      {
        id: 1,
        threadId: "t-1",
        title: "Who owned Pell Creek to Orrin?",
        askedAt: "2026-12-26T10:00:00Z",
        working: false,
      },
      {
        id: 2,
        threadId: "t-2",
        title: "Diameters in the north",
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
} satisfies Meta<typeof ChatsList>

export default meta
type Story = StoryObj<typeof meta>

/** Rename or Delete, from a chat's menu; its dots show once the row has focus. */
async function press(what: string) {
  screen.getByRole("button", { name: /^Diameters in the north/ }).focus()
  await userEvent.click(
    screen.getByRole("button", { name: "More for Diameters in the north" })
  )
  await userEvent.click(await screen.findByRole("menuitem", { name: what }))
}

/** Two chats, each under its day: the second still being answered. */
export const Listed: Story = {
  play: async ({ canvas, args }) => {
    await expect(args.onLook).toHaveBeenCalled()
    await userEvent.click(
      canvas.getByRole("button", {
        name: /^Diameters in the north.*working on an answer/,
      })
    )
    await expect(args.onOpen).toHaveBeenCalledWith(2)
  },
}

/** A right click opens the same menu, as in the left list. */
export const RightClick: Story = {
  name: "Right click",
  play: async ({ canvas }) => {
    await userEvent.pointer({
      keys: "[MouseRight]",
      target: canvas.getByRole("button", { name: /^Who owned/ }),
    })
    const menu = within(await screen.findByRole("menu"))
    await expect(
      menu.getAllByRole("menuitem").map((item) => item.textContent)
    ).toEqual(["Rename", "Delete"])
  },
}

/** A name is typed in the row's place. */
export const Renaming: Story = {
  play: async (context) => {
    const { args } = context
    await press("Rename")
    const box = context.canvas.getByRole("textbox", {
      name: "Name of the chat",
    })
    await expect(box).toHaveValue("Diameters in the north")
    // The name is selected and the cursor is in it: typing replaces it.
    await expect(box).toHaveFocus()
    await userEvent.keyboard("North, by size{Enter}")
    await expect(args.onRename).toHaveBeenCalledWith(2, "North, by size")
    await waitFor(() =>
      expect(context.canvas.queryByRole("textbox")).toBeNull()
    )
  },
}

/** Esc leaves the name as it was, and the list as it was. */
export const RenamingLeft: Story = {
  name: "Renaming, left",
  play: async (context) => {
    await press("Rename")
    await userEvent.type(
      context.canvas.getByRole("textbox"),
      "Something else{Escape}"
    )
    await expect(context.canvas.queryByRole("textbox")).toBeNull()
    await expect(context.args.onRename).not.toHaveBeenCalled()
  },
}

/** A name that could not be saved stays in the box, with why. */
export const RenamingFailed: Story = {
  name: "Renaming, not saved",
  args: { onRename: fn(() => Promise.resolve(false)) },
  play: async (context) => {
    await press("Rename")
    await userEvent.type(context.canvas.getByRole("textbox"), " now{Enter}")
    await expect(await context.canvas.findByRole("alert")).toHaveTextContent(
      "Couldn't save. Nothing was changed. Try again."
    )
  },
}

/** Deleting asks first: what is lost, what stops and what still waits. */
export const Deleting: Story = {
  play: async (context) => {
    await press("Delete")
    const row = within(
      context.canvas.getByRole("article", {
        name: "Delete “Diameters in the north”?",
      })
    )
    await expect(
      await row.findByText(/still working.*2 cards in it still wait for you/)
    ).toBeVisible()
    await expect(context.args.onDelete).not.toHaveBeenCalled()
    await userEvent.click(row.getByRole("button", { name: "Delete" }))
    await expect(context.args.onDelete).toHaveBeenCalledWith(2)
  },
}

/** A chat that could not be deleted is still there, with why. */
export const DeletingFailed: Story = {
  name: "Deleting, not done",
  args: { onDelete: fn(() => Promise.resolve(false)) },
  play: async (context) => {
    await press("Delete")
    await userEvent.click(
      context.canvas.getByRole("button", { name: "Delete" })
    )
    await expect(await context.canvas.findByRole("alert")).toHaveTextContent(
      "Couldn't delete the chat. Nothing was changed."
    )
    await userEvent.click(
      context.canvas.getByRole("button", { name: "Cancel" })
    )
    await expect(context.canvas.queryByRole("article")).toBeNull()
  },
}

/** Nothing was asked yet. */
export const Empty: Story = {
  args: { chats: [] },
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
    await expect(context.canvas.getByRole("alert")).toBeVisible()
    await expect(
      context.canvas.getByRole("button", { name: /^Who owned/ })
    ).toBeVisible()
  },
}
