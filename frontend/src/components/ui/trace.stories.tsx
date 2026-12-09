import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { Icon } from "@/components/icons/icon"

import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "./trace"

/**
 * shadcn AI Elements' Trace (Chain of Thought), base. Studio draws what the
 * Agent read above an answer with it (`Studio/Agent/Steps`; Figma section 13,
 * `260:10851`). Here are its own states, with invented steps.
 */
const meta = {
  title: "UI/Trace",
  component: Trace,
  parameters: { width: "chat" },
} satisfies Meta<typeof Trace>

export default meta
type Story = StoryObj<typeof meta>

const STEPS = [
  { text: "Read section S-0149", done: true },
  { text: "Read the claims of Harlow to Brecken", done: true },
  { text: "Read the sources of its owner", done: false },
]

function Lines({ status }: { status?: "error" | "pending" }) {
  return (
    <Trace role="list" aria-label="What the Agent did">
      {STEPS.map((step) => (
        <div key={step.text} role="listitem">
          <TraceLine status={status ?? (step.done ? undefined : "running")}>
            <TraceIcon>
              <Icon name={step.done ? "check" : "history"} />
            </TraceIcon>
            <TraceTitle>{step.text}</TraceTitle>
          </TraceLine>
        </div>
      ))}
    </Trace>
  )
}

/** Lines while the Agent works: done ones ticked, the last one running. */
export const Working: Story = { render: () => <Lines /> }

/** Lines not reached yet, faded. */
export const Pending: Story = {
  render: () => <Lines status="pending" />,
  // Token question for Figma: shadcn fades a pending line to 60% over muted
  // text, under AA contrast. Reported, not failed, until the owner decides.
  parameters: { a11y: { test: "todo" } },
}

/** A step that failed reads in the destructive colour. */
export const Failed: Story = {
  render: () => (
    <Trace>
      <TraceLine status="error">
        <TraceIcon>
          <Icon name="warning" />
        </TraceIcon>
        <TraceTitle>Could not read the sources</TraceTitle>
      </TraceLine>
    </Trace>
  ),
}

/** A line with a count at its end. */
export const WithDescription: Story = {
  name: "With description",
  // Token question for Figma: the description is muted text at 70%, under
  // AA contrast. Reported, not failed, until the owner decides.
  parameters: { a11y: { test: "todo" } },
  render: () => (
    <Trace>
      <TraceLine>
        <TraceIcon>
          <Icon name="search" />
        </TraceIcon>
        <TraceTitle>Searched the journals</TraceTitle>
        <TraceDescription>12 pages</TraceDescription>
      </TraceLine>
    </Trace>
  ),
}

/** A long line is cut with an ellipsis at the chat's width. */
export const LongLine: Story = {
  name: "Long line",
  render: () => (
    <Trace>
      <TraceLine>
        <TraceIcon>
          <Icon name="source" />
        </TraceIcon>
        <TraceTitle>
          Read Invented Gas Review 1932-03-01, Vol 32 Iss 3, pages 40 to 44, for
          the owner of Wexley Junction to Adair Compressor Station No. 4
        </TraceTitle>
      </TraceLine>
    </Trace>
  ),
}

function Folded({ open }: { open?: boolean }) {
  return (
    <TraceCollapsible defaultOpen={open}>
      <TraceCollapsibleTrigger>
        <TraceLine>
          <TraceIcon>
            <Icon name="check" />
          </TraceIcon>
          <TraceTitle>Read 3 things in store</TraceTitle>
        </TraceLine>
      </TraceCollapsibleTrigger>
      <TraceCollapsibleContent>
        <Lines />
      </TraceCollapsibleContent>
    </TraceCollapsible>
  )
}

/** Folded after an answer: one line that opens the steps. */
export const FoldedSteps: Story = {
  name: "Folded",
  render: () => <Folded />,
}

/** A click on the folded line opens the steps. */
export const Unfolded: Story = {
  render: () => <Folded />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Read 3 things in store" })
    )
    await expect(
      await canvas.findByRole("list", { name: "What the Agent did" })
    ).toBeVisible()
  },
}
