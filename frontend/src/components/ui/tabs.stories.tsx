import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, waitFor } from "storybook/test"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs"

/**
 * shadcn's Tabs, base-nova, in the redesign's look (Figma Tabs, `3:149`):
 * two views of one thing, never two things. The right panel starts with
 * Details and History.
 */
const meta = {
  title: "Controls/Tabs",
  component: Tabs,
  parameters: { width: "panel-right" },
} satisfies Meta<typeof Tabs>

export default meta
type Story = StoryObj<typeof meta>

/** Details chosen; History a click away. */
export const DetailsAndHistory: Story = {
  name: "Details and History",
  render: () => (
    <Tabs defaultValue="details">
      <TabsList variant="line">
        <TabsTrigger value="details">Details</TabsTrigger>
        <TabsTrigger value="history">History</TabsTrigger>
      </TabsList>
      <TabsContent value="details" className="type-body">
        Owner, Operator, Diameter
      </TabsContent>
      <TabsContent value="history" className="type-body">
        Set by a person on 3 May
      </TabsContent>
    </Tabs>
  ),
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole("tab", { name: "Details" })).toHaveAttribute(
      "aria-selected",
      "true"
    )
    await userEvent.click(canvas.getByRole("tab", { name: "History" }))
    await waitFor(() =>
      expect(canvas.getByText("Set by a person on 3 May")).toBeVisible()
    )
  },
}
