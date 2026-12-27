import { useMemo } from "react"

import type { MentionGroup, MentionOption } from "@/components/mention-menu"
import type { AgentStatement } from "@/data/agent/answer"
import {
  NO_PIPELINE_ID,
  pipelineLabel,
  plural,
  sectionLabel,
} from "@/data/derive"
import type { Mentioned } from "@/data/question"
import type { Section } from "@/data/schema"

import { useSelectionAttachments } from "../add-to-agent"
import { useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import { useWords } from "../words-context"

type Option = MentionOption<Mentioned>

const MOST_PIPELINES = 5
const MOST_SECTIONS = 8
const MOST_IN_ONE = 200
const LETTERS = 3

const fold = (text: string) => text.toLocaleLowerCase()

function best<T extends { name: string; code: string }>(
  things: readonly T[],
  query: string,
  most: number
): T[] {
  const needle = fold(query)
  if (!needle) return things.slice(0, most)
  const ranked: T[][] = [[], [], []]
  for (const thing of things) {
    const name = fold(thing.name)
    const code = fold(thing.code)
    if (name.startsWith(needle) || code === needle) ranked[0].push(thing)
    else if (name.includes(` ${needle}`)) ranked[1].push(thing)
    else if (
      needle.length >= LETTERS &&
      (name.includes(needle) || code.startsWith(needle))
    )
      ranked[2].push(thing)
  }
  return ranked.flat().slice(0, most)
}

function sectionsSaid(statements: readonly AgentStatement[]): string[] {
  const found = statements.flatMap((s) => s.view?.section_ids ?? [])
  return found.length > 0
    ? found
    : statements.flatMap((s) =>
        s.refs.flatMap((ref) => (ref.type === "feature" ? [ref.id] : []))
      )
}

export function useMentions(
  lastAnswer: readonly AgentStatement[] | undefined
): (query: string) => MentionGroup<Mentioned>[] {
  const w = useWords()
  const { network, sectionById } = useStudioData()
  const selected = useSelectionAttachments()
  const selection = useStudio((s) => s.selection)
  const clicked = useStudio((s) => s.clicked)
  const setPicking = useStudio((s) => s.setAgentPicking)

  const { pipelines, sections, sizes } = useMemo(() => {
    const sizes = new Map<string | null, number>()
    for (const s of network.sections)
      sizes.set(s.pipelineId, (sizes.get(s.pipelineId) ?? 0) + 1)
    return {
      sizes,
      pipelines: network.pipelines.map((p) => ({
        id: p.id,
        name: pipelineLabel(p),
        code: p.code,
      })),
      sections: network.sections.map((s) => ({
        name: sectionLabel(s),
        code: s.code,
        section: s,
      })),
    }
  }, [network])

  const ofSections = (
    these: readonly Section[],
    meta: string,
    icon: Option["icon"]
  ): Option[] => {
    if (these.length === 0 || these.length > MOST_IN_ONE) return []
    const name =
      these.length === 1
        ? sectionLabel(these[0])
        : plural(these.length, "section")
    return [
      {
        key: `${meta}:${name}`,
        icon: these.length === 1 ? "section" : icon,
        label: name,
        meta,
        pick: {
          name,
          item: {
            kind: these.length === 1 ? "section" : "sections",
            attachments: these.map((s) => ({
              pipelineId: s.pipelineId ?? NO_PIPELINE_ID,
              sectionIds: [s.id],
            })),
          },
        },
      },
    ]
  }
  const ofPipeline = (id: string, meta: string): Option[] => {
    const pipeline = network.pipelines.find((p) => p.id === id)
    if (!pipeline) return []
    const name = pipelineLabel(pipeline)
    return [
      {
        key: `pipeline:${id}`,
        icon: "branch",
        label: name,
        meta,
        pick: {
          name,
          item: {
            kind: "pipeline",
            attachments: [{ pipelineId: id, sectionIds: "all" }],
          },
        },
      },
    ]
  }
  const known = (ids: Iterable<string>) =>
    [...new Set(ids)].flatMap((id) => sectionById.get(id) ?? [])

  const hereNow = (): Option[] => {
    const [first] = selected
    const whole =
      selected.length === 1 && first.sectionIds === "all" ? first : null
    const inDetails =
      clicked?.id === undefined || selection.has(clicked.id)
        ? []
        : clicked.kind === "pipeline" && whole?.pipelineId !== clicked.id
          ? ofPipeline(clicked.id, "open in Details")
          : clicked.kind === "section"
            ? ofSections(known([clicked.id]), "open in Details", "section")
            : []
    return [
      ...(whole
        ? ofPipeline(whole.pipelineId, "selected")
        : ofSections(known(selection), "selected", "tool-select")),
      ...ofSections(
        known(sectionsSaid(lastAnswer ?? [])),
        "from the last answer",
        "layers"
      ),
      ...inDetails,
    ]
  }

  return (query) => {
    const here = query ? [] : hereNow()
    const searching = here.length === 0
    const groups: MentionGroup<Mentioned>[] = [
      { name: "Here now", options: here },
      {
        name: `${w.Line}s`,
        options: best(
          searching ? pipelines : [],
          query,
          MOST_PIPELINES
        ).flatMap((p) =>
          ofPipeline(p.id, plural(sizes.get(p.id) ?? 0, "section"))
        ),
      },
      {
        name: "Sections",
        options: best(searching ? sections : [], query, MOST_SECTIONS).flatMap(
          ({ section, code, name }) =>
            ofSections([section], "", "section").map((option) => ({
              ...option,
              key: `section:${section.id}`,
              meta: name === code ? undefined : code,
            }))
        ),
      },
      {
        name: "Pick",
        options: query
          ? []
          : [
              {
                key: "pick",
                icon: "pin",
                label: "Pick on the map",
                meta: "click sections",
                pick: () => setPicking(true),
              },
            ],
      },
    ]
    return groups.filter((group) => group.options.length > 0)
  }
}
