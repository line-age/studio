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

/** The small window that asks before a chat is deleted. */
const asked = async () =>
  within(
    await screen.findByRole("alertdialog", {
      name: "Delete “Diameters in the north”?",
    })
  )

/** Deleting asks first: what is lost, what stops and what still waits. */
export const Deleting: Story = {
  play: async ({ args }) => {
    await press("Delete")
    const window = await asked()
    await waitFor(() =>
      expect(
        window.getByText("2 cards in it still wait for you.")
      ).toBeVisible()
    )
    await expect(window.getByText(/still working on an answer/)).toBeVisible()
    // Enter pressed by accident deletes nothing.
    await waitFor(() =>
      expect(window.getByRole("button", { name: "Cancel" })).toHaveFocus()
    )
    await expect(args.onDelete).not.toHaveBeenCalled()
  },
}

/** Pressing Delete deletes that chat, and the window goes. */
export const Deleted: Story = {
  play: async ({ args }) => {
    await press("Delete")
    await userEvent.click(
      (await asked()).getByRole("button", { name: "Delete" })
    )
    await expect(args.onDelete).toHaveBeenCalledWith(2)
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
  },
}

/** Esc or Cancel keeps the chat, and goes back to its row. */
export const DeletingLeft: Story = {
  name: "Deleting, left",
  play: async ({ args, canvas }) => {
    await press("Delete")
    await asked()
    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
    await expect(args.onDelete).not.toHaveBeenCalled()
    await waitFor(() =>
      expect(
        canvas.getByRole("button", { name: /^Diameters in the north/ })
      ).toHaveFocus()
    )
  },
}

/** While it is deleted the window stays: neither button nor Esc does anything. */
export const DeletingNow: Story = {
  name: "Deleting, under way",
  args: { onDelete: fn(() => new Promise<boolean>(() => undefined)) },
  play: async () => {
    await press("Delete")
    const window = await asked()
    await userEvent.click(window.getByRole("button", { name: "Delete" }))
    await expect(
      window.getByRole("button", { name: "Deleting" })
    ).toBeDisabled()
    await expect(window.getByRole("button", { name: "Cancel" })).toBeDisabled()
    await userEvent.keyboard("{Escape}")
    await expect(screen.getByRole("alertdialog")).toBeVisible()
  },
}

/** A chat that could not be deleted is still there; the window says so. */
export const DeletingFailed: Story = {
  name: "Deleting, not done",
  args: { onDelete: fn(() => Promise.resolve(false)) },
  play: async () => {
    await press("Delete")
    const window = await asked()
    await userEvent.click(window.getByRole("button", { name: "Delete" }))
    await expect(await window.findByRole("alert")).toHaveTextContent(
      "Couldn't delete the chat. Nothing was changed."
    )
    await expect(
      window.getByRole("button", { name: "Try again" })
    ).toBeEnabled()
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
