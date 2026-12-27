import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { DoneAction } from "@/components/done-line"
import { Button } from "@/components/ui/button"

import { WaitingLine } from "./waiting-line"

/** The Agent stopped before a step that spends or writes; the next move is the person's. */
const meta = {
  title: "Studio/Agent/Chat/WaitingLine",
  component: WaitingLine,
  parameters: { width: "chat" },
  args: { children: null },
} satisfies Meta<typeof WaitingLine>

export default meta
type Story = StoryObj<typeof meta>

const notNow = fn()
const search = fn()
const show = fn()

/** Before a paid search: Not now spends nothing, Search runs it. */
export const BeforeASearch: Story = {
  name: "Before a search",
  args: {
    children: (
      <>
        <Button size="sm" variant="ghost" onClick={notNow}>
          Not now
        </Button>
        <Button size="sm" variant="outline" onClick={search}>
          Search
        </Button>
      </>
    ),
  },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.queryByText("esc to cancel")).toBeNull()
    await userEvent.click(canvas.getByRole("button", { name: "Search" }))
    await expect(search).toHaveBeenCalledOnce()
  },
}

/** Above the message box: how many cards wait in the thread, and Show next goes to each. */
export const AboveTheMessageBox: Story = {
  name: "Above the message box",
  args: {
    words: "2 waiting for you",
    children: <DoneAction onClick={show}>Show next</DoneAction>,
  },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "2 waiting for you"
    )
    await userEvent.click(canvas.getByRole("button", { name: "Show next" }))
    await expect(show).toHaveBeenCalledOnce()
  },
}
