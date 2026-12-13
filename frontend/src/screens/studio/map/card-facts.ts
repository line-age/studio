import { pipelineLabel } from "@/data/derive"
import { wordsOf } from "@/data/network-words"
import type { Network, Section } from "@/data/schema"
import { noLine, sectionFacts } from "@/data/section-facts"

/** One field of the section card: a value, a link, or Unknown (null). */
export interface CardFact {
  label: string
  value: string | null
  /** The pipeline the value names, for the Pipeline field's link. */
  pipelineId?: string
}

const OPERATOR = "Operator"

/**
 * What the section card says about a section (Figma SectionCard, `6:204`):
 * its name, then Code, Pipeline, Owner, Operator, the network's size fact,
 * First seen, Last seen and Length, each as it reads now. An unnamed
 * section goes by its code in the title and has no Code field.
 */
export function cardFacts(
  section: Section,
  network: Pick<Network, "pipelines" | "network">
): { title: string; facts: CardFact[] } {
  const said = sectionFacts(section, network)
  const pipeline = section.pipelineId
    ? network.pipelines.find((p) => p.id === section.pipelineId)
    : undefined
  const factFor = (label: string) =>
    said.facts.find((fact) => fact.label === label)
  // The section's own operator first, as its row reads; else its pipeline's.
  const operator =
    section.values.find((row) => row.attribute === OPERATOR)?.value ??
    pipeline?.claims.find(
      (claim) => claim.attribute === OPERATOR && claim.value !== null
    )?.value ??
    null
  const rest = said.facts.filter(
    (fact) => fact.label !== "Name" && fact.label !== "Owner"
  )
  return {
    title: said.title,
    facts: [
      ...(section.name !== null
        ? [{ label: "Code", value: section.code }]
        : []),
      pipeline
        ? {
            label: wordsOf(network).Line,
            value: pipelineLabel(pipeline),
            pipelineId: pipeline.id,
          }
        : { label: wordsOf(network).Line, value: noLine(wordsOf(network)) },
      factFor("Owner") ?? { label: "Owner", value: null },
      { label: OPERATOR, value: operator },
      ...rest,
    ],
  }
}
