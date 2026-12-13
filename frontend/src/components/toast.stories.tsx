import type { Meta, StoryObj } from "@storybook/react-vite"
import { toast } from "sonner"
import { expect, fn, screen, waitFor } from "storybook/test"

import { Button } from "@/components/ui/button"
import { Toaster } from "@/components/ui/sonner"

import { toastDone, toastFailed, toastKept, toastPlain } from "./toast"

/**
 * The four toasts (Figma Toast, `21:2368`): dark, bottom centre, one at a
 * time. Each story shows its toast when the button is pressed.
 */
const meta = {
  title: "Controls/Toast",
  parameters: { width: "fit" },
  beforeEach: () => {
    toast.dismiss()
  },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

const undo = fn()
const retry = fn()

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

/** Done: what changed, with Undo. */
export const Done: Story = {
  render: () => (
    <Show show={() => toastDone("Diameter set on 3 sections", undo)} />
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Show" }))
    await userEvent.click(await screen.findByRole("button", { name: "Undo" }))
    await expect(undo).toHaveBeenCalled()
  },
}

/** Done and kept: a value replaced, the earlier one kept in History. */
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
    await expect(screen.queryByRole("button", { name: "Undo" })).toBeNull()
  },
}

/** Failed: nothing was changed, why, and Try again. */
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
    await userEvent.click(
      await screen.findByRole("button", { name: "Try again" })
    )
    await expect(retry).toHaveBeenCalled()
  },
}

/** Plain: a short notice. A second toast takes the first one's place. */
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
    // The first toast is held back, not shown beside it.
    await waitFor(() =>
      expect(screen.getByText("Copied").closest("li")).toHaveAttribute(
        "data-visible",
        "false"
      )
    )
  },
}
