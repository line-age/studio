import type { Meta, StoryObj } from "@storybook/react-vite"
import { toast } from "sonner"
import { expect, fn, screen, waitFor } from "storybook/test"

import { Button } from "@/components/ui/button"
import { Toaster } from "@/components/ui/sonner"

import { toastDone, toastFailed, toastKept, toastPlain } from "./toast"

/**
 * The four toasts (Figma Toast, `21:2368`): a light card, bottom centre, one at a
 * time. Each story shows its toast when the button is pressed.
 */
const meta = {
  title: "Feedback/Toast",
  parameters: { width: "fit" },
  beforeEach: () => {
    toast.dismiss()
  },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

const undo = fn()
const retry = fn()

/** The mark a toast leads with (a check or a warning), or null for none. */
const markOf = (words: HTMLElement) =>
  words.closest("li")?.querySelector("[data-icon] svg") ?? null

function Show({ show }: { show: () => void }) {
  return (
    <>
      <Button variant="outline" onClick={show}>
        Show
      </Button>
      <Toaster position="top-left" offset={{ top: 64, left: 12 }} />
    </>
  )
}

/** Done: a green check, what changed, with Undo. */
export const Done: Story = {
  render: () => (
    <Show show={() => toastDone("Diameter set on 3 sections", undo)} />
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Show" }))
    const words = await screen.findByText("Diameter set on 3 sections")
    await expect(markOf(words)).toHaveClass("text-state-cited")
    await userEvent.click(await screen.findByRole("button", { name: "Undo" }))
    await expect(undo).toHaveBeenCalled()
  },
}

/** Done and kept: a green check, a value replaced, the earlier one kept in History. */
export const DoneAndKept: Story = {
  name: "Done and kept",
  render: () => (
    <Show
      show={() =>
        toastKept("Owner replaced", "The earlier value is kept in History.")
      }
    />
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Show" }))
    const detail = await screen.findByText(
      "The earlier value is kept in History."
    )
    // The toast fades in.
    await waitFor(() => expect(detail).toBeVisible())
    await expect(markOf(detail)).toHaveClass("text-state-cited")
    await expect(screen.queryByRole("button", { name: "Undo" })).toBeNull()
  },
}

/** Failed: a red warning mark, nothing was changed, why, and Try again. */
export const Failed: Story = {
  render: () => (
    <Show
      show={() =>
        toastFailed(
          "Couldn't save. Nothing was changed.",
          "Another person changed this section first.",
          retry
        )
      }
    />
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Show" }))
    const words = await screen.findByText("Couldn't save. Nothing was changed.")
    await expect(markOf(words)).toHaveClass("text-state-rejected")
    await userEvent.click(
      await screen.findByRole("button", { name: "Try again" })
    )
    await expect(retry).toHaveBeenCalled()
  },
}

/** Plain: a short notice, no mark. A second toast takes the first one's place. */
export const Plain: Story = {
  render: () => (
    <Show
      show={() => {
        toastPlain("Copied")
        toastPlain("Link copied")
      }}
    />
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Show" }))
    const notice = await screen.findByText("Link copied")
    await waitFor(() => expect(notice).toBeVisible())
    await expect(markOf(notice)).toBeNull()
    // The first toast is held back, not shown beside it.
    await waitFor(() =>
      expect(screen.getByText("Copied").closest("li")).toHaveAttribute(
        "data-visible",
        "false"
      )
    )
  },
}
