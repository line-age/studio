import type { ReactNode } from "react"

import { ClaimCard, type ClaimDetail } from "@/components/claim-card"
import { GroupLabel } from "@/components/group-label"
import { Icon } from "@/components/icons/icon"
import { WarningMark } from "@/components/warning-mark"
import { Hint } from "@/components/hint"
import { ProposalLink } from "@/components/proposal-link"
import { SourceCard } from "@/components/source-card"
import { StatusLabel } from "@/components/status-label"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { useDetailLookup, useSectionDetail } from "@/data/detail-store"
import {
  BUILD_DATE_ATTRIBUTE,
  pipelineLabel,
  sectionLabel,
} from "@/data/derive"
import { shortId } from "@/data/short-id"
import {
  BY_HAND_SOURCE,
  citedCount,
  editionWords,
  featureIdentity,
  inheritedWords,
  noQuoteWords,
  periodWords,
  PIPELINE_ROW,
  proposedEndsFor,
  proposedEndWords,
  proposedMembershipWords,
  roleWords,
  shortDay,
  sourceKindWords,
  valueWords,
} from "@/data/evidence"
import { contradiction, entriesOf, FROM_PIPELINE_KEYS } from "@/data/facts"
import { attributeStoreKey } from "@/data/store/to-network"
import {
  membershipRefs,
  proposalRefs,
  STARTERS,
  type AgentRef,
} from "@/data/question"
import type { Citation, Claim, ClaimEntry, Section } from "@/data/schema"

import { AddToAgentMenu, useAskAgent } from "../add-to-agent"
import { useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import { useOpenPipeline } from "../use-open-pipeline"
import { CitationFooter } from "./footer"
import { useWords } from "../words-context"

/*
 * Where a value comes from: one claim of a section at a time (Figma section 21,
 * `488:19869`). The title is the claim; under it what is proposed for it and
 * its sources, one card each; then the section's other claims, one line each,
 * a click swapping the pop-up to that one. Opened from a claim row in the right
 * panel and from a source in an Agent's answer. Read only.
 */

/** Under a proposal: asks the Agent what is proposed and why. Decides nothing. */
function AskAboutProposals({ refs }: { refs: AgentRef[] }) {
  const askAgent = useAskAgent()
  const closeCitation = useStudio((s) => s.closeCitation)
  if (refs.length === 0) return null
  return (
    <ProposalLink
      badge="Proposed"
      onClick={() => {
        // The question goes to the Agent's panel: the pop-up steps aside.
        closeCitation()
        askAgent([], { refs, words: STARTERS.proposed })
      }}
    >
      Ask the Agent about this
    </ProposalLink>
  )
}

/**
 * Under an Unknown with nothing proposed: the way on is to ask what could be
 * looked for. Decides nothing; the window steps aside for the Agent.
 */
function AskAboutUnknown({
  section,
  attribute,
}: {
  section: Section
  attribute: string
}) {
  const askAgent = useAskAgent()
  const closeCitation = useStudio((s) => s.closeCitation)
  return (
    <Button
      variant="outline"
      size="sm"
      className="self-start"
      onClick={() => {
        closeCitation()
        askAgent([], {
          refs: [
            { kind: "claim", owner: "section", ownerId: section.id, attribute },
          ],
          words: STARTERS.lookFor,
        })
      }}
    >
      <Icon name="ask" />
      Ask the Agent about this
    </Button>
  )
}

/** What a source does for the claim, a map's edition, and where in it. */
function whereWords(citation: Citation): string | undefined {
  const parts = [
    roleWords(citation.role),
    citation.inheritedFrom && `from ${shortId(citation.inheritedFrom)}`,
    editionWords(citation),
    citation.locator,
  ].filter((part) => part !== undefined && part !== "")
  return parts.length > 0 ? parts.join(" · ") : undefined
}

/** "1 source", "2 sources"; a value typed by hand cites none. */
function sourcesLabel(citations: readonly Citation[]): string {
  const n = citedCount(citations)
  if (n > 0) return sourcesWords(n).replace(/^./, (c) => c.toUpperCase())
  return citations.length > 0 ? "Entered by hand" : "No source"
}

/** A card's lines under the value: the period, its history, who made it. */
function entryDetails(
  entry: ClaimEntry,
  appliesTo: ReactNode | undefined
): ClaimDetail[] {
  const on = (day: string | undefined) => (day ? ` · ${shortDay(day)}` : "")
  return [
    { label: "Period", value: periodWords(entry.valid) },
    ...(appliesTo !== undefined
      ? [{ label: "Applies to", value: appliesTo }]
      : []),
    ...(entry.inheritedFrom
      ? [
          {
            label: "From",
            value: `${shortId(entry.inheritedFrom)}, linked to this section: its history`,
          },
        ]
      : []),
    ...(entry.foundBy
      ? [{ label: "Found by", value: `${entry.foundBy}${on(entry.madeAt)}` }]
      : []),
    ...(entry.state === "proposed"
      ? [{ label: "Accepted by", value: "Nobody yet" }]
      : entry.acceptedBy
        ? [
            {
              label: "Accepted by",
              value: `${entry.acceptedBy}${on(entry.acceptedAt)}`,
            },
          ]
        : []),
    ...(entry.setBy
      ? [{ label: "Set by", value: `${entry.setBy}${on(entry.madeAt)}` }]
      : []),
    // Nobody named: still say when it was made.
    ...(!entry.foundBy && !entry.setBy && entry.madeAt
      ? [{ label: "Made", value: shortDay(entry.madeAt) }]
      : []),
    ...(entry.replaced.length > 0
      ? [{ label: "Replaced", value: entry.replaced.join(", ") }]
      : []),
  ]
}

/** One claim as a card, its sources inside it. */
function EntryCard({
  section,
  attribute,
  entry,
  firstIndex,
  notice,
}: {
  section: Section
  attribute: string
  entry: ClaimEntry
  /** Set when this claim is one of two that disagree. */
  notice?: string
  /** Where its citations start among the claim's, for asking about one; none for a proposal. */
  firstIndex: number | null
}) {
  const w = useWords()
  const openPipeline = useOpenPipeline()
  const closeCitation = useStudio((s) => s.closeCitation)
  const { network } = useStudioData()
  const line = entry.fromPipeline
    ? network.pipelines.find((p) => p.id === entry.fromPipeline)
    : undefined
  // A fact a section may read from its pipeline says whose this one is.
  const appliesTo: ReactNode | undefined = line ? (
    <button
      type="button"
      className="rounded-sm text-left text-link underline-offset-2 outline-none hover:underline focus-visible:shadow-focus-ring"
      onClick={() => {
        closeCitation()
        openPipeline(line.id)
      }}
    >
      From the {w.line} {pipelineLabel(line)}
    </button>
  ) : section.pipelineId !== null && attribute in FROM_PIPELINE_KEYS ? (
    "This section only"
  ) : undefined
  return (
    <ClaimCard
      value={entry.value && valueWords(attribute, entry.value)}
      mark={notice ? <WarningMark why={notice} /> : undefined}
      proposed={entry.state === "proposed"}
      details={entryDetails(entry, appliesTo)}
      sourcesLabel={sourcesLabel(entry.citations)}
    >
      {entry.citations.length > 0
        ? entry.citations.map((citation, index) => (
            <AddToAgentMenu
              key={index}
              refs={
                firstIndex === null
                  ? []
                  : [
                      {
                        kind: "citation",
                        sectionId: section.id,
                        attribute,
                        index: firstIndex + index,
                      },
                    ]
              }
            >
              {citation.source === BY_HAND_SOURCE ? (
                <li className="flex flex-col gap-1 p-3">
                  <span className="type-ui-sm-medium">Entered by hand</span>
                  <span className="type-ui-xs text-muted-foreground">
                    Someone typed this value in Studio. No source is cited for
                    it yet.
                  </span>
                </li>
              ) : (
                <SourceCard
                  kind={sourceKindWords(citation.sourceKind)}
                  title={citation.source}
                  where={whereWords(citation)}
                  quote={citation.quote}
                  note={noQuoteWords(citation)}
                  href={citation.url ?? citation.archiveUrl}
                />
              )}
            </AddToAgentMenu>
          ))
        : undefined}
    </ClaimCard>
  )
}

/** "Accepted · 2" and its cards. */
function EntryGroup({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-2">
      <GroupLabel className="h-auto uppercase">{label}</GroupLabel>
      <ul aria-label={label} className="flex flex-col gap-3">
        {children}
      </ul>
    </div>
  )
}

/**
 * Every claim of one fact, one card each: accepted first, then proposed
 * (Figma section 30). A proposed end or cut is told under the proposals,
 * never decided here.
 */
function ClaimBody({
  section,
  claim,
  notice,
}: {
  section: Section
  claim: Claim
  /** Why the row is marked, in the row's own sentence. */
  notice?: string
}) {
  const details = useDetailLookup()
  const ends = proposedEndsFor(section, claim.attribute)
  const entries = entriesOf(claim)
  const accepted = entries.filter((e) => e.state === "accepted")
  const proposed = entries.filter((e) => e.state === "proposed")
  const starts = accepted.map((_, i) =>
    accepted.slice(0, i).reduce((n, e) => n + e.citations.length, 0)
  )
  // A map shows a line was there by its date; it never says when it was built.
  const mapsOnly =
    claim.attribute !== BUILD_DATE_ATTRIBUTE &&
    accepted.length > 0 &&
    accepted.every((e) =>
      e.citations.every((c) => c.sourceKind === "map_sheet")
    )
  const uncited = claim.uncited ?? 0
  // Build date has no claims of its own: its cards are status claims.
  const readFromStatus = claim.attribute === BUILD_DATE_ATTRIBUTE
  const key = attributeStoreKey(claim.attribute)
  const pair = notice && key ? contradiction(key, accepted) : null
  // Citations from the section's history in a claim that is not wholly so.
  const inherited = accepted.some((e) => e.inheritedFrom)
    ? []
    : accepted.flatMap((e) => e.citations.flatMap((c) => c.inheritedFrom ?? []))
  return (
    <section
      aria-label={`${claim.attribute} of ${sectionLabel(section)}`}
      className="flex flex-col gap-3"
    >
      {notice && (
        <p className="flex gap-2 rounded-lg bg-muted px-2.5 py-2 type-ui-sm">
          <Icon name="warning" className="mt-0.5 size-3.5" />
          <span>{notice}</span>
        </p>
      )}
      {readFromStatus && (
        <p className="rounded-lg bg-muted px-2.5 py-2 type-ui-sm">
          A section has no build date of its own. This is read from its status:
          under construction in a year, or in operation from one.
        </p>
      )}
      {accepted.length === 0 ? (
        <>
          <p className="flex items-center gap-2 type-ui-xs text-muted-foreground">
            <StatusLabel status="unknown" size="sm" />
            {readFromStatus
              ? "No status claim says when it was built."
              : ends.some((end) => end.kind === "end")
                ? "No accepted claim yet. Confirming cites both editions."
                : proposed.length > 0
                  ? "No accepted claim yet."
                  : "No source yet."}
          </p>
          {proposed.length === 0 && ends.length === 0 && (
            <AskAboutUnknown section={section} attribute={claim.attribute} />
          )}
        </>
      ) : (
        <EntryGroup
          label={
            readFromStatus
              ? `Status · ${accepted.length} accepted`
              : `Accepted · ${accepted.length}`
          }
        >
          {accepted.map((entry, i) => (
            <EntryCard
              key={entry.id ?? i}
              section={section}
              attribute={claim.attribute}
              entry={entry}
              firstIndex={starts[i]}
              notice={pair?.includes(entry) ? notice : undefined}
            />
          ))}
        </EntryGroup>
      )}
      {inherited.length > 0 && (
        <Hint className="type-ui-xs">{inheritedWords(inherited)}</Hint>
      )}
      {mapsOnly && (
        <Hint className="type-ui-xs">
          A map shows the line was there by its date. It does not say when it
          was built.
        </Hint>
      )}
      {uncited > 0 && (
        <Hint className="type-ui-xs">
          {uncited === 1
            ? "1 claim has no source, so it is not a value."
            : `${uncited} claims have no source, so they are not values.`}
        </Hint>
      )}
      {(proposed.length > 0 || ends.length > 0) && (
        <div className="flex flex-col gap-2">
          {proposed.length > 0 && (
            <EntryGroup label={`Proposed · ${proposed.length}`}>
              {proposed.map((entry, i) => (
                <EntryCard
                  key={entry.id ?? i}
                  section={section}
                  attribute={claim.attribute}
                  entry={entry}
                  firstIndex={null}
                />
              ))}
            </EntryGroup>
          )}
          {ends.map((end) => (
            <Hint key={end.id}>{proposedEndWords(end)}</Hint>
          ))}
          <AskAboutProposals
            refs={proposalRefs(section, claim.attribute, details)}
          />
        </div>
      )}
    </section>
  )
}

/** Which pipeline a section is in: confirmed, proposed, or Unknown. */
function PipelineBody({ section }: { section: Section }) {
  const w = useWords()
  const { network } = useStudioData()
  const byId = new Map(network.pipelines.map((p) => [p.id, p]))
  const pipeline = section.pipelineId ? byId.get(section.pipelineId) : undefined
  const proposed = pipeline ? [] : section.proposedMemberships
  return (
    <section
      aria-label={`${w.Line} of ${sectionLabel(section)}`}
      className="flex flex-col gap-3"
    >
      {proposed.length > 0 && (
        <div className="flex flex-col gap-2">
          <GroupLabel>
            {proposed.length === 1 ? "Proposal" : "Proposals"}
          </GroupLabel>
          {proposed.map((membership) => {
            const target = byId.get(membership.pipelineId)
            return target ? (
              <Hint key={membership.id}>
                {proposedMembershipWords(membership, target, w)}
              </Hint>
            ) : null
          })}
          <AskAboutProposals refs={membershipRefs(section)} />
        </div>
      )}
      <Hint className="type-ui-xs">
        {pipeline
          ? `A person confirmed that this section is part of the ${w.line}. Which ${w.line} a section belongs to is a judgement; no source is cited for it.`
          : proposed.length > 0
            ? `Which ${w.line} a section belongs to is a judgement a person confirms. No source is cited for it.`
            : `No link places this section in a ${w.line}, and none is proposed. It shows in the Sections list only.`}
      </Hint>
    </section>
  )
}

/** The claim's detail is not read yet, or could not be. */
function NotRead({ section }: { section: Section }) {
  const { status, retry } = useSectionDetail(section)
  if (status === "loading") {
    return (
      <div className="flex flex-col gap-1.5" aria-label="Reading sources">
        <Skeleton className="h-3 w-2/3" />
        <Skeleton className="h-3 w-1/2" />
      </div>
    )
  }
  return (
    <div role="alert" className="flex items-center gap-2">
      <span className="flex-1 type-ui-xs text-muted-foreground">
        {status === "failed"
          ? "Could not read the sources of this claim."
          : "No sources read for this claim."}
      </span>
      <Button variant="outline" size="xs" onClick={retry}>
        {status === "failed" ? "Try again" : "Read again"}
      </Button>
    </div>
  )
}

/** "1 source", "2 sources", "no source". */
function sourcesWords(n: number): string {
  return n === 0 ? "no source" : n === 1 ? "1 source" : `${n} sources`
}

/** The section's other claims, one line each; a click swaps the pop-up. */
function OtherClaims({
  section,
  claims,
  current,
}: {
  section: Section
  claims: readonly Claim[]
  current: string
}) {
  const openCitation = useStudio((s) => s.openCitation)
  const others = section.values.filter((v) => v.attribute !== current)
  if (others.length === 0) return null
  return (
    <nav aria-label="Other facts of this section" className="flex flex-col">
      <GroupLabel>Other facts of this section</GroupLabel>
      <ul className="flex flex-col">
        {others.map((value) => {
          const claim = claims.find((c) => c.attribute === value.attribute)
          const n = citedCount(claim?.citations)
          const label = (
            <span className="min-w-0 type-ui-sm break-words">
              {value.attribute}:{" "}
              {value.value ?? <StatusLabel status="unknown" size="sm" />}
            </span>
          )
          // Unknown with nothing proposed has nothing to show (as in the panel).
          if (value.value === null && value.proposals === 0) {
            return (
              <li
                key={value.attribute}
                className="flex items-center border-t border-border-subtle py-2"
              >
                {label}
              </li>
            )
          }
          return (
            <li key={value.attribute} className="border-t border-border-subtle">
              <button
                type="button"
                onClick={() => openCitation(section.id, value.attribute)}
                className="flex w-full items-center justify-between gap-3 py-2 text-left outline-none focus-visible:shadow-focus-ring"
              >
                {label}
                <span className="shrink-0 type-ui-xs text-link">
                  {value.proposals > 0 && n === 0
                    ? value.proposals === 1
                      ? "1 proposal"
                      : `${value.proposals} proposals`
                    : sourcesWords(n)}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

/**
 * The pop-up for one claim of a section. Mounts at studio screen level; the
 * store's `openedCitation` says which section and claim.
 */
export function CitationDialog() {
  const w = useWords()
  const opened = useStudio((s) => s.openedCitation)
  const closeCitation = useStudio((s) => s.closeCitation)
  const { sectionById, network } = useStudioData()
  const section = opened ? sectionById.get(opened.sectionId) : undefined
  const { detail } = useSectionDetail(section)
  const isOpen = opened !== null && section !== undefined
  const attribute = opened?.attribute ?? ""
  const pipelineRow = attribute === PIPELINE_ROW
  const claim = detail?.claims.find((c) => c.attribute === attribute)

  const pipeline =
    pipelineRow && section?.pipelineId
      ? network.pipelines.find((p) => p.id === section.pipelineId)
      : undefined

  return (
    <Dialog open={isOpen} onOpenChange={(next) => !next && closeCitation()}>
      <DialogContent className="flex max-h-[85vh] flex-col gap-0 p-0 sm:max-w-lg">
        {section && (
          <>
            <DialogHeader className="min-w-0 flex-row flex-wrap items-baseline gap-x-2 gap-y-0.5 border-b px-4 py-3 pr-10">
              <DialogTitle className="type-ui-sm-semibold break-words">
                {pipelineRow ? (
                  pipeline ? (
                    `${w.Line}: ${pipelineLabel(pipeline)}`
                  ) : (
                    <>
                      {w.Line}: <StatusLabel status="unknown" size="sm" />
                    </>
                  )
                ) : (
                  attribute
                )}
              </DialogTitle>
              <DialogDescription className="type-ui-xs text-muted-foreground">
                {featureIdentity(section, w)} · {section.code}
              </DialogDescription>
            </DialogHeader>
            <div className="flex min-h-0 flex-col gap-4 overflow-y-auto px-4 py-3">
              {pipelineRow ? (
                <PipelineBody section={section} />
              ) : detail && claim ? (
                <ClaimBody
                  section={{ ...section, proposedEnds: detail.proposedEnds }}
                  claim={claim}
                  notice={
                    claim.notice ??
                    section.values.find((v) => v.attribute === attribute)
                      ?.notice
                  }
                />
              ) : (
                <NotRead section={section} />
              )}
              {detail && (
                <OtherClaims
                  section={section}
                  claims={detail.claims}
                  current={attribute}
                />
              )}
            </div>
            <CitationFooter
              section={section}
              attribute={pipelineRow ? null : attribute}
            />
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
