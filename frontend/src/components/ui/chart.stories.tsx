import type { Meta, StoryObj } from "@storybook/react-vite"
import { Bar, BarChart, XAxis } from "recharts"
import { expect, waitFor } from "storybook/test"

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "./chart"

const config = {
  sections: { label: "Sections", color: "var(--chart-1)" },
} satisfies ChartConfig

const data = [
  { size: "6 in", sections: 67 },
  { size: "8 in", sections: 290 },
  { size: "12 in", sections: 404 },
]

/**
 * shadcn's chart (Recharts): the container that hands a chart our colours,
 * and its tooltip. The Agent's chart widgets are built on it. Invented data.
 */
const meta = {
  title: "Parts/Chart",
  component: ChartContainer,
  parameters: { width: "chat" },
  args: { config, children: <></> },
  render: (args) => (
    <ChartContainer {...args} className="aspect-auto h-40 w-full">
      <BarChart accessibilityLayer data={data}>
        <XAxis dataKey="size" tickLine={false} axisLine={false} />
        <ChartTooltip defaultIndex={1} content={<ChartTooltipContent />} />
        <Bar dataKey="sections" fill="var(--color-sections)" radius={4} />
      </BarChart>
    </ChartContainer>
  ),
} satisfies Meta<typeof ChartContainer>

export default meta
type Story = StoryObj<typeof meta>

/** A bar chart with its tooltip open on the second bar. */
export const WithTooltip: Story = {
  name: "With tooltip",
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getByText("290")).toBeVisible())
  },
}
