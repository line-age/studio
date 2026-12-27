import type { Meta, StoryObj } from "@storybook/react-vite"
import { toast } from "sonner"
import { expect, fn, screen, waitFor } from "storybook/test"

import { Button } from "./button"
import { Toaster } from "./sonner"

/**
 * shadcn's Sonner in Studio's look: a light card, our icons, the state colour
 * beside its words, an action as a small outline button. Each story shows
 * one toast when a button is pressed, as the app shows one after a save.
 */
const meta = {
  title: "Feedback/Sonner",
  component: Toaster,
  parameters: { width: "fit" },
  // A story's toasts start from none.
  beforeEach: () => {
    toast.dismiss()
  },
} satisfies Meta<typeof Toaster>

export default meta
type Story = StoryObj<typeof meta>

const undo = fn()

function Show({ label, show }: { label: string; show: () => void }) {
  return (
    <>
      <Button variant="outline" onClick={show}>
        {label}
      </Button>
      <Toaster position="top-left" offset={{ top: 64, left: 12 }} />
    </>
  )
}

/** A saved change, with Undo. */
export const Saved: Story = {
  render: () => (
    <Show
      label="Save"
      show={() =>
        toast.success("Diameter set on 3 sections", {
          action: { label: "Undo", onClick: undo },
        })
      }
    />
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Save" }))
    await userEvent.click(await screen.findByRole("button", { name: "Undo" }))
    await expect(undo).toHaveBeenCalled()
  },
}

/** A failed save says nothing was changed, and why. */
export const Failed: Story = {
  render: () => (
    <Show
      label="Save"
      show={() =>
        toast.error("Couldn't save. Nothing was changed.", {
          description: "Someone changed this section a moment ago.",
        })
      }
    />
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Save" }))
    await waitFor(async () =>
      expect(
        await screen.findByText("Someone changed this section a moment ago.")
      ).toBeVisible()
    )
  },
}

/** A plain message, no state. */
export const Message: Story = {
  render: () => <Show label="Decide" show={() => toast("Proposal decided")} />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Decide" }))
    await waitFor(async () =>
      expect(await screen.findByText("Proposal decided")).toBeVisible()
    )
  },
}
