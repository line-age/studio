import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import type { AgentAnswerRef, AgentStatement } from "@/data/agent/answer"

import { AgentSources } from "./agent-sources"

/** A claim an answer rests on, cited to `source`. */
const claim = (id: string, source: string): AgentAnswerRef => ({
  type: "claim",
  id,
  feature_id: "11111111-1111-4111-8111-111111111111",
  attribute: "owner",
  status: "accepted",
  label: "Alder to Birch",
  source,
})

const GAZETTE = "Example Gazette, vol. 32 no. 3, p. 41"
const MAP = "Example Trunk Lines map, 1931 edition"

const answer = (...refs: AgentAnswerRef[][]): AgentStatement[] =>
  refs.map((r) => ({ kind: "answer", text: "Alder Gas Co. owns it.", refs: r }))

/**
 * Every source an answer rests on, once each, folded at its end ("Used 2
 * sources", Figma section 13, `260:10851`). A source opens the claim it was
 * cited for. An answer with no source shows nothing.
 */
const meta = {
  title: "Studio/Agent/Sources",
  component: AgentSources,
  args: {
    // The gazette twice: listed once.
    statements: answer(
      [claim("c-1", GAZETTE)],
      [claim("c-2", MAP), claim("c-3", GAZETTE)]
    ),
    open: fn(),
  },
  parameters: { width: "chat" },
} satisfies Meta<typeof AgentSources>

export default meta
type Story = StoryObj<typeof meta>

const trigger = (canvas: {
  getByRole: (role: "button", options: { name: string }) => HTMLElement
}) => canvas.getByRole("button", { name: "Used 2 sources" })

/** Folded under the answer, counting each source once. */
export const Folded: Story = {
  play: async ({ canvas }) => {
    await expect(trigger(canvas)).toHaveAttribute("aria-expanded", "false")
  },
}

/** One source: the singular. */
export const OneSource: Story = {
  name: "One source",
  args: { statements: answer([claim("c-1", GAZETTE)]) },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", { name: "Used 1 source" })
    ).toBeVisible()
  },
}

/** Opened: one line per source. */
export const Opened: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(trigger(canvas))
    await expect(
      canvas.getAllByRole("listitem").map((item) => item.textContent)
    ).toEqual([GAZETTE, MAP])
  },
}

/** A source opens the claim it was cited for. */
export const OpenASource: Story = {
  name: "Open a source",
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(trigger(canvas))
    await userEvent.click(canvas.getByRole("button", { name: MAP }))
    await expect(args.open).toHaveBeenCalledWith(
      expect.objectContaining({ id: "c-2", source: MAP })
    )
  },
}
