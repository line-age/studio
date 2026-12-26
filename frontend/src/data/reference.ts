import { pipelineLabel, plural, sectionLabel } from "./derive"
import type { NetworkWords } from "./network-words"
import type { QuestionItem } from "./question"
import type { Network, Section } from "./schema"

export interface Reference {
  key: string
  kind: "section" | "sections" | "pipeline" | "claim" | "source" | "proposal"
  name: string
  detail?: string
  title?: string
}

export function pipelineReference(
  key: string,
  name: string,
  count: number,
  total: number,
  words: Pick<NetworkWords, "line">
): Reference {
  if (count === total)
    return { key, kind: "pipeline", name, detail: `whole ${words.line}` }
  return {
    key,
    kind: "pipeline",
    name,
    detail: `${count} of ${total}`,
    title: `${name} · ${count} of ${plural(total, "section")}`,
  }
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
  const attached = new Map<string, Section[]>()
  for (const item of about) {
    const section =
      item.kind === "section" && item.id ? sections.get(item.id) : undefined
    if (!section) continue
    const group = section.pipelineId ?? section.id
    attached.set(group, [...(attached.get(group) ?? []), section])
  }
  const drawn = new Set<string>()
  let unknownSections = 0
  let unknownPipelines = 0
  const references: Reference[] = []
  about.forEach((item, i) => {
    const key = `${item.kind}:${item.id ?? i}`
    switch (item.kind) {
      case "section": {
        const section = item.id ? sections.get(item.id) : undefined
        if (!section) {
          unknownSections += 1
          return
        }
        const group = section.pipelineId ?? section.id
        if (drawn.has(group)) return
        drawn.add(group)
        const together = attached.get(group) ?? []
        const pipeline = pipelines.get(group)
        references.push(
          together.length > 1 && pipeline
            ? pipelineReference(
                key,
                pipelineLabel(pipeline),
                together.length,
                network.sections.filter((s) => s.pipelineId === group).length,
                words
              )
            : { key, kind: "section", name: sectionLabel(section) }
        )
        return
      }
      case "pipeline": {
        const pipeline = item.id ? pipelines.get(item.id) : undefined
        if (!pipeline) unknownPipelines += 1
        else
          references.push({
            key,
            kind: "pipeline",
            name: pipelineLabel(pipeline),
            detail: `whole ${words.line}`,
          })
        return
      }
      case "claim":
        references.push({
          key,
          kind: "claim",
          name: item.on?.attribute ?? "Claim",
          detail: nameOf(item.on),
        })
        return
      case "citation":
        references.push({
          key,
          kind: "source",
          name: "Source",
          detail: [item.on?.attribute, nameOf(item.on)]
            .filter(Boolean)
            .join(" of "),
        })
        return
      case "link":
        references.push({
          key,
          kind: "proposal",
          name: "Proposal",
          detail: nameOf(item.on),
        })
    }
  })
  if (unknownSections > 0)
    references.push({
      key: "unknown:sections",
      kind: "sections",
      name: plural(unknownSections, "section"),
    })
  if (unknownPipelines > 0)
    references.push({
      key: "unknown:pipelines",
      kind: "pipeline",
      name: plural(unknownPipelines, words.line),
    })
  return references
}
