import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"
import { expect, fn } from "storybook/test"

import { WorkingLine } from "@/components/working-line"
import type { ToolKey } from "@/data/agent/widget-spec"

import { PlanSteps, type PlanStep } from "./plan-steps"
import { StepEnd } from "./step-end"
import { TOOLS, runningWords } from "./tool-words"

const STEPS: PlanStep[] = [
  { label: "Filter: near Tulsa, no owner", state: "waiting" },
  { label: "Count km per state", state: "waiting" },
  { label: "Draw the chart", state: "waiting" },
]

/**
 * One question start to end (Figma `127:667`): the plan shows once, each
 * step ticks off and leaves its line, and the working line is always last.
 * Invented data.
 */
function OneQuestion({ start = 0 }: { start?: number }) {
  const [at, setAt] = useState(start)
  const steps = STEPS.map((s, i) => ({
    ...s,
    state: i < at ? "done" : i === at ? "running" : "waiting",
    note: i === 0 && at > 0 ? "23 sections" : undefined,
  })) satisfies PlanStep[]
  const running: ToolKey | undefined =
    at === 0 ? "filter" : at === 1 ? "count" : undefined
  return (
    <div className="flex flex-col gap-3">
      <PlanSteps steps={steps} />
      {at > 0 ? (
        <StepEnd
          ending="done"
          icon="filter"
          sentence="Filtered: near Tulsa, no owner · 23 of 2,324"
          doneWord="Undo"
          onPress={fn()}
        />
      ) : null}
      {at < STEPS.length ? (
        <WorkingLine
          words={
            running === "count"
              ? runningWords(running).concat(" km per state")
              : running
                ? runningWords(running)
                : "Writing the answer"
          }
          icon={running ? TOOLS[running].icon : undefined}
          onStop={fn()}
        />
      ) : null}
      <button
        type="button"
        onClick={() => setAt((a) => Math.min(STEPS.length, a + 1))}
        className="self-start rounded-sm type-micro text-muted-foreground underline"
      >
        Next step (story only)
      </button>
    </div>
  )
}

/** The Agent's working states: the plan, the working line, how each step ends. */
const meta = {
  title: "Studio/Agent/Widgets/Working states",
  component: PlanSteps,
  parameters: { width: "chat" },
  args: { steps: STEPS },
} satisfies Meta<typeof PlanSteps>

export default meta
type Story = StoryObj<typeof meta>

/**
 * The working line's "(esc to cancel)" is text/off on white, under AA: the
 * token question WorkingLine's own stories carry (a11y todo there too).
 */
const WITH_WORKING_LINE = { a11y: { test: "todo" } } as const

/** Planning: the steps, none started. */
export const Planning: Story = {
  parameters: WITH_WORKING_LINE,
  render: () => (
    <div className="flex flex-col gap-3">
      <PlanSteps steps={STEPS} />
      <WorkingLine words="Planning 3 steps" onStop={fn()} />
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByText("3 steps")).toBeVisible()
  },
}

/** Step 2 running: step 1 left its line, the working line is last. */
export const StepTwoRunning: Story = {
  parameters: WITH_WORKING_LINE,
  name: "Step 2 running",
  render: () => <OneQuestion start={1} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByText("1 of 3 done")).toBeVisible()
    await expect(canvas.getByText("Counting km per state")).toBeVisible()
    await expect(
      canvas.getByRole("listitem", { current: "step" })
    ).toHaveTextContent("Count km per state")
  },
}

/** Every step done: the plan folds to "3 steps, done" and opens on a click. */
export const AllDone: Story = {
  parameters: WITH_WORKING_LINE,
  name: "All done",
  render: () => <OneQuestion start={2} />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: /story only/ }))
    const plan = canvas.getByRole("button", { name: /3 steps, done/ })
    await expect(plan).toHaveAttribute("aria-expanded", "false")
    await userEvent.click(plan)
    await expect(canvas.getAllByRole("listitem")).toHaveLength(3)
  },
}

/** The five ways a step ends, each with its line. */
export const HowAStepEnds: Story = {
  name: "How a step ends",
  render: () => (
    <div className="flex flex-col gap-3">
      <StepEnd
        ending="done"
        icon="filter"
        sentence="Filtered: near Tulsa, no owner · 23 of 2,324"
        doneWord="Undo"
        onPress={fn()}
      />
      <StepEnd
        ending="nothing"
        icon="journal"
        sentence="Searched 3 journals, 1929 to 1931: no passage names Pell Creek"
        onPress={fn()}
      />
      <StepEnd
        ending="stopped"
        sentence="Stopped by you after 2 of 3 steps"
        onPress={fn()}
      />
      <StepEnd
        ending="failed"
        icon="pin"
        sentence="Couldn't read the places along the line. Nothing was changed."
        onPress={fn()}
      />
      <StepEnd
        ending="cannot"
        sentence="Line weight cannot be changed: heavy means in a pipeline"
      />
    </div>
  ),
  play: async ({ canvas }) => {
    for (const word of ["Undo", "Widen", "Go on", "Try again"]) {
      await expect(canvas.getByRole("button", { name: word })).toBeVisible()
    }
    await expect(canvas.getAllByRole("button")).toHaveLength(4)
  },
}
