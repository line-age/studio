import type {
  ProposedEnd,
  Section,
  SectionDetail,
  SectionLink,
} from "@/data/schema"

interface ShownLinks {
  ends: readonly ProposedEnd[]
  links: readonly SectionLink[]
  read: boolean
}

export function shownLinks(
  section: Pick<Section, "proposedEnds" | "links">,
  detail: SectionDetail | null | undefined
): ShownLinks {
  const inFull = new Map(
    (detail?.proposedEnds ?? []).map((end) => [end.id, end])
  )
  return {
    ends: section.proposedEnds.map((end) => inFull.get(end.id) ?? end),
    links: detail?.links ?? section.links ?? [],
    read: detail != null,
  }
}
