import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor } from "storybook/test"

import { Button } from "./button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./dialog"

/**
 * shadcn's Dialog, base-nova. Every change in Studio opens a modal built on
 * it (Figma section 20, `469:17256`; `Parts/EditModal` is Studio's own).
 * Here is the stock one, with invented words.
 */
const meta = {
  title: "Menus and pop-ups/Dialog",
  component: Dialog,
  args: { onOpenChange: fn() },
  parameters: { width: "fit" },
} satisfies Meta<typeof Dialog>

export default meta
type Story = StoryObj<typeof meta>

function Example({
  onOpenChange,
  long,
}: {
  onOpenChange?: () => void
  long?: boolean
}) {
  return (
    <Dialog onOpenChange={onOpenChange}>
      <DialogTrigger render={<Button variant="outline" />}>
        Clear chat
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Clear the chat for everyone?</DialogTitle>
          <DialogDescription>
            {long
              ? "Every message goes, for everyone who uses this Studio. What cite found stays, so its findings can still be proposed. Nothing in the network changes: no section, pipeline or claim is touched, and nothing waiting in the inbox is decided."
              : "Every message goes, for everyone. Nothing in the network changes."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>
            Cancel
          </DialogClose>
          <Button variant="destructive">Clear chat</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Closed: the button that opens it. */
export const Closed: Story = { render: (args) => <Example {...args} /> }

/** Open: title, words, and the footer with Cancel and the action. */
export const Open: Story = {
  render: (args) => <Example {...args} />,
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Clear chat" }))
    await waitFor(async () =>
      expect(
        await screen.findByRole("dialog", {
          name: "Clear the chat for everyone?",
        })
      ).toBeVisible()
    )
    await expect(args.onOpenChange).toHaveBeenCalled()
  },
}

/** Escape closes it, and focus goes back to the button that opened it. */
export const ClosedByEscape: Story = {
  name: "Closed by Escape",
  render: (args) => <Example {...args} />,
  play: async ({ canvas, userEvent }) => {
    const trigger = canvas.getByRole("button", { name: "Clear chat" })
    await userEvent.click(trigger)
    const dialog = await screen.findByRole("dialog")
    // The dialog takes the focus a moment after it shows; Escape before that
    // can land outside it.
    await waitFor(() =>
      expect(dialog.contains(document.activeElement)).toBe(true)
    )
    await userEvent.keyboard("{Escape}")
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    )
    await waitFor(() => expect(trigger).toHaveFocus())
  },
}

/** Long words wrap inside the dialog's width. */
export const LongText: Story = {
  name: "Long text",
  render: (args) => <Example {...args} long />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Clear chat" }))
    await waitFor(async () =>
      expect(await screen.findByRole("dialog")).toBeVisible()
    )
  },
}
