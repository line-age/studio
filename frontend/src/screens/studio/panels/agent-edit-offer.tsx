import { FoundSet } from "@/components/found-set"
import type { AgentStatement } from "@/data/agent/answer"
import { latest } from "@/data/facts"
import type { Network } from "@/data/schema"

import { useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"

type EditOffer = NonNullable<AgentStatement["edit"]>

/** The form's fields are named as Studio shows them: "Diameter", "Owner". */
export function fieldOf(attribute: string): string {
  return attribute.charAt(0).toUpperCase() + attribute.slice(1)
}

const same = (a: string | null | undefined, b: string) =>
  a != null && a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * Whether what the offer filled in is now saved: every section it is for holds
 * that value as its own, or the pipeline holds it now. Read from the loaded data, so
 * it holds after a reload with nothing kept in the thread.
 */
export function offerSaved(network: Network, offer: EditOffer): boolean {
  const field = fieldOf(offer.attribute)
  if (offer.target === "pipeline") {
    const pipeline = network.pipelines.find(
      (p) => p.id === offer.feature_ids[0]
    )
    // The value in force now: the latest claim, as a pipeline's row reads it.
    const said = (pipeline?.claims ?? []).flatMap((c) =>
      c.attribute === field && c.value !== null
        ? [{ value: c.value, valid: c.valid }]
        : []
    )
    const now = latest(said)[0]
    return same(now?.value, offer.value)
  }
  return offer.feature_ids.every((id) => {
    const section = network.sections.find((s) => s.id === id)
    return (
      section?.values.some(
        (v) =>
          v.attribute === field && !v.fromPipeline && same(v.value, offer.value)
      ) ?? false
    )
  })
}

/**
 * The Edit form the Agent filled in from the person's words (Figma section 36,
 * board B): a line, not a card, since opening the window writes nothing; Save
 * in the window writes, as it always does. It stays current until the value
 * is saved, so a window closed without saving opens again.
 */
export function AgentEditOffer({
  text,
  note,
  offer,
}: {
  text: string
  note?: string | null
  offer: EditOffer
}) {
  const { network } = useStudioData()
  const edit = useStudio((s) => s.edit)
  const open = () => {
    const prefill = { [fieldOf(offer.attribute)]: offer.value }
    edit(
      offer.target === "pipeline"
        ? { kind: "edit-pipeline", pipelineId: offer.feature_ids[0], prefill }
        : { kind: "edit-sections", sectionIds: offer.feature_ids, prefill }
    )
  }
  return (
    <FoundSet
      line={text}
      note={note ?? undefined}
      state={offerSaved(network, offer) ? "past" : "current"}
      actions={[{ label: "Open the Edit window", onPress: open }]}
    />
  )
}
