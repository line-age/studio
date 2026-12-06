import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import type { AgentAnswerRef, AgentStatement } from "@/data/agent/answer"

import { AgentStatementView } from "./agent-statement"

/**
 * One statement of the Agent's answer (Figma section 13), each kind in its own
 * look: a grey prefix for what is not a claim, sections as links, a source
 * pill for what it rests on. Code writes the words of every kind but `answer`.
 * Invented data; seen as the chat shows it, 416 wide.
 */

const SECTION = "11111111-1111-4111-8111-111111111111"
const NEIGHBOUR = "44444444-4444-4444-8444-444444444444"
const LOADED: Record<string, string> = {
  [SECTION]: "Alder to Birch",
  [NEIGHBOUR]: "Birch to Cedar",
}

const section: AgentAnswerRef = {
  type: "feature",
  id: SECTION,
  label: "Alder to Birch",
}

const owner: AgentAnswerRef = {
  type: "claim",
  id: "c-1",
  feature_id: NEIGHBOUR,
  attribute: "owner",
  status: "accepted",
  label: "Birch to Cedar",
  source: "Example Gazette, vol. 32 no. 3, p. 52",
}

const statement = (
  kind: AgentStatement["kind"],
  text: string,
  refs: AgentAnswerRef[] = []
): AgentStatement => ({ kind, text, refs })

const meta = {
  title: "Studio/Agent/Statement",
  component: AgentStatementView,
  decorators: [
    (Story) => (
      <div className="w-104">
        <Story />
      </div>
    ),
  ],
  args: {
    statement: statement("answer", "Its diameter is 12 in, by 1932.", [
      section,
    ]),
    name: (id: string) => LOADED[id] ?? null,
    open: fn(),
  },
} satisfies Meta<typeof AgentStatementView>

export default meta
type Story = StoryObj<typeof meta>

/** The Agent's own words in the house shape: a sentence, then labelled lines. */
export const Answer: Story = {
  args: {
    statement: statement(
      "answer",
      "It is a section in Oklahoma.\n\nKnown: its diameter is 12 in, by 1932.\nNot known: its name, owner and operator.\nOn the map: Alder to Birch is first shown on the 1932 map.",
      [section]
    ),
  },
  play: async ({ canvas, userEvent, args }) => {
    for (const label of ["Known", "Not known", "On the map"])
      await expect(canvas.getByText(label)).toBeVisible()
    await userEvent.click(
      canvas.getByRole("button", { name: "Alder to Birch" })
    )
    await expect(args.open).toHaveBeenCalledWith(
      expect.objectContaining({ id: SECTION })
    )
  },
}

/** Worked out by code, not a claim: "Inferred" (what it means on focus is an RTL test). */
export const WorkedOut: Story = {
  name: "Worked out",
  args: {
    statement: statement(
      "worked_out",
      "Alder to Birch is first shown on the 1932 map.",
      [section]
    ),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Inferred")).toBeVisible()
  },
}

/** Worked out over two lines: the prefix still opens it. */
export const WorkedOutTwoLines: Story = {
  name: "Worked out, two lines",
  args: {
    statement: statement(
      "worked_out",
      "Alder to Birch is first shown on the 1932 map.\nIt is about 76 km long as drawn.",
      [section]
    ),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Inferred")).toBeVisible()
  },
}

/** Where to look next, found by a rule: never a fact. */
export const Lead: Story = {
  args: {
    statement: statement(
      "lead",
      "Birch to Cedar, drawn touching Alder to Birch, has the owner Invented Gas Co., by 1932. Worth checking whether that holds for Alder to Birch.",
      [section, owner]
    ),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/Lead, not a fact/)).toBeVisible()
  },
}

/** A claim store holds, with its source as a pill that opens it. */
export const FactWithSource: Story = {
  name: "Fact with its source",
  args: {
    statement: statement(
      "fact",
      "The owner of Birch to Cedar is Invented Gas Co., by 1932.",
      [owner]
    ),
  },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: /from Example Gazette/ })
    )
    await expect(args.open).toHaveBeenCalledWith(owner)
  },
}

/** A value a person typed into Studio: entered by hand, never a citation. */
export const EnteredByHand: Story = {
  name: "Entered by hand",
  args: {
    statement: statement("answer", "Its diameter is 31 in.", [
      { ...owner, attribute: "diameter", source: "Studio edit" },
    ]),
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", { name: "Entered by hand, open it" })
    ).toBeVisible()
    await expect(canvas.queryByText("Studio edit")).toBeNull()
  },
}

/** "What did I ask before?": the person's own words, oldest first. */
export const AskedBefore: Story = {
  name: "Earlier questions",
  args: {
    statement: statement(
      "asked_before",
      "Earlier in this chat you asked, oldest first:\n- “Who owns it?”\n- “How long is it?”\n- “Who owns it?”"
    ),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("listitem")).toHaveLength(3)
  },
}

const LONG_QUESTION =
  "What do the 1931 and 1937 maps say about where this line ran between Alder and Birch, who owned it in those years, whether the diameter changed when it was relaid, and whether any of the journals mention a second pipe laid beside it along the river crossing south of Cedar, because the traced line seems to bend there?"

/** The last ten of a long chat, one of them a long question. */
export const AskedBeforeLong: Story = {
  name: "Earlier questions, a long chat",
  args: {
    statement: statement(
      "asked_before",
      [
        "Your last 10 questions in this chat, oldest first:",
        ...[
          "Who owns it?",
          "How long is it?",
          LONG_QUESTION,
          "And its diameter?",
          "Which maps show it?",
          "What is it drawn touching?",
          "Find the owner, through Alder.",
          "Who traced it?",
          "What can you do?",
          "Ask my first question again.",
        ].map((q) => `- “${q}”`),
      ].join("\n")
    ),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("listitem")).toHaveLength(10)
  },
}

/** An earlier question asked again: this line, then its answer, read now. */
export const AskedAgain: Story = {
  name: "Asked again",
  args: {
    statement: statement(
      "asked_again",
      "Asked again, and read now: “Who owns it?”"
    ),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/Asked again, and read now/)).toBeVisible()
  },
}

/** Who traced one section: code puts the name in, the model never sees it. */
export const Traced: Story = {
  args: {
    statement: statement(
      "traced",
      "Alder to Birch was traced by Jordan Sample.",
      [section]
    ),
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", { name: "Alder to Birch" })
    ).toBeVisible()
  },
}

/** A value the person asked to set: Open Edit fills the form (its press is an RTL test). */
export const EditOffer: Story = {
  name: "Edit offer",
  args: {
    statement: {
      ...statement(
        "edit_offer",
        "I filled in the Edit form: diameter 20 in for Alder to Birch. Open it, check it, add the source and save. Nothing is changed until you save.",
        [section]
      ),
      edit: {
        target: "sections",
        feature_ids: [SECTION],
        attribute: "diameter",
        value: "20 in",
      },
    },
  },
}
