import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { Button } from "@/components/ui/button"

import { WaitingLine } from "./waiting-line"

/** The Agent stopped before a step that spends or writes; the next move is the person's. */
const meta = {
  title: "Agent/WaitingLine",
  component: WaitingLine,
  parameters: { width: "chat" },
  args: { children: null },
} satisfies Meta<typeof WaitingLine>

export default meta
type Story = StoryObj<typeof meta>

const notNow = fn()
const search = fn()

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

/** At the foot of the thread: the card above holds the buttons, so none here. */
export const AtTheFoot: Story = {
  name: "At the foot of the thread",
  args: { children: undefined },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "Waiting for you"
    )
    await expect(canvas.queryByRole("button")).toBeNull()
  },
}
