import { pipelineLabel, plural, sectionLabel } from "./derive"
import type { NetworkWords } from "./network-words"
import type { QuestionItem } from "./question"
import type { Network } from "./schema"

export interface Reference {
  key: string
  kind: "section" | "sections" | "pipeline" | "claim" | "source" | "proposal"
  name: string
  detail?: string
  title?: string
}

const NAMED = 20

export function wholePipeline(
  key: string,
  name: string,
  words: Pick<NetworkWords, "line">
): Reference {
  return { key, kind: "pipeline", name, detail: `whole ${words.line}` }
}

export function askedAbout(
  about: readonly QuestionItem[],
  network: Network,
  words: Pick<NetworkWords, "line">
): Reference[] {
  if (about.length === 0) return []
  const sections = new Map(network.sections.map((s) => [s.id, s]))
  const pipelines = new Map(network.pipelines.map((p) => [p.id, p]))
  const nameOf = (on: QuestionItem["on"]) => {
    const section = on?.sectionId && sections.get(on.sectionId)
    const pipeline = on?.pipelineId && pipelines.get(on.pipelineId)
    return section
      ? sectionLabel(section)
      : pipeline
        ? pipelineLabel(pipeline)
        : undefined
  }
  const items = new Map(
    about.map((item, i) => [`${item.kind}:${item.id ?? i}`, item])
  )
  const asked = [...items.values()].filter((i) => i.kind === "section").length
  let countedSections = 0
  let unknownPipelines = 0
  const references: Reference[] = []
  for (const [key, item] of items) {
    switch (item.kind) {
      case "section": {
        const section = item.id ? sections.get(item.id) : undefined
        if (section && asked <= NAMED)
          references.push({ key, kind: "section", name: sectionLabel(section) })
        else countedSections += 1
        break
      }
      case "pipeline": {
        const pipeline = item.id ? pipelines.get(item.id) : undefined
        if (pipeline)
          references.push(wholePipeline(key, pipelineLabel(pipeline), words))
        else unknownPipelines += 1
        break
      }
      case "claim":
        references.push({
          key,
          kind: "claim",
          name: item.on?.attribute ?? "Claim",
          detail: nameOf(item.on),
          title: [item.on?.attribute, "Claim", nameOf(item.on)]
            .filter(Boolean)
            .join(" · "),
        })
        break
      case "citation":
        references.push({
          key,
          kind: "source",
          name: "Source",
          detail: [item.on?.attribute, nameOf(item.on)]
            .filter(Boolean)
            .join(" of "),
        })
        break
      case "link":
        references.push({
          key,
          kind: "proposal",
          name: "Proposal",
          detail: nameOf(item.on),
        })
    }
  }
  if (countedSections > 0)
    references.push({
      key: "counted:sections",
      kind: "sections",
      name: plural(countedSections, "section"),
    })
  if (unknownPipelines > 0)
    references.push({
      key: "unknown:pipelines",
      kind: "pipeline",
      name: plural(unknownPipelines, words.line),
    })
  return references
}
