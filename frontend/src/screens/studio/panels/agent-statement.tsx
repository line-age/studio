import { BY_HAND_SOURCE } from "@/data/evidence"
import { createContext, use, type ReactNode } from "react"

import { Icon } from "@/components/icons/icon"
import { Badge } from "@/components/ui/badge"
import { assertNever } from "@/lib/assert-never"
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import type {
  AgentAnswerRef,
  AgentStatement,
  AnswerLine,
  AnswerPiece,
} from "@/data/agent/answer"
import { linesOf } from "@/data/agent/answer-lines"
import { isCitationRole } from "@/data/schema"

import { AgentFoundSet } from "./agent-found-set"
import { AgentChangeCard } from "./agent-change-card"
import { AgentEditOffer } from "./agent-edit-offer"
import { AgentFindingCard } from "./agent-finding"
import { AgentNotice } from "./agent-notice"
import { AgentSearchCard } from "./agent-search-card"
import { AgentNextStep } from "./agent-next-step"
import { AgentWidget } from "./agent-widget"
import { partFor, STATEMENT_KINDS } from "./statement-kinds"
import { Waits } from "./waits"

/** Proposes a finding by its handle; null while nothing may be sent. */
export const ProposeFinding = createContext<
  ((handle: string, target?: string) => void) | null
>(null)

/*
 * One statement of an answer (Figma section 13). Each kind of thing has its
 * own look, so none is taken for another:
 *  - the kind, when it is not a claim: a grey prefix ("Inferred", "Lead,
 *    not in store"), with what it means on hover where the word is not enough;
 *  - a section the sentence names: a link in the text, which opens it;
 *  - what it rests on: a neutral pill with the source icon, the source and
 *    page; a click opens the claim. Its state is in the sentence's words.
 */

/**
 * The labels an answer may open a line with, so every answer has the same
 * shape: what is known, what is proposed, what is not known, what the map
 * shows. A line that starts with one is drawn with the label set apart.
 */
const LABELS = [
  "Known",
  "Proposed",
  "Not known",
  "On the map",
  "Same",
  "Different",
  "Sections",
  "Where to look",
] as const
const LABELLED = new RegExp(`^(${LABELS.join("|")}):\\s+`)

/** Said on a name Studio cannot open: the area it loaded leaves it out. */
export const NOT_LOADED =
  "Not open in Studio: it lies outside the area Studio loaded."

function thingOf(
  piece: AnswerPiece,
  refs: readonly AgentAnswerRef[]
): AgentAnswerRef | undefined {
  const ref = piece.kind === "thing" ? refs[piece.ref ?? -1] : undefined
  return ref?.type === "claim" && ref.feature_id
    ? { type: "feature", id: ref.feature_id, label: ref.label }
    : ref
}

function Pieces({
  pieces,
  refs,
  open,
  loaded,
}: {
  pieces: readonly AnswerPiece[]
  refs: readonly AgentAnswerRef[]
  open: (ref: AgentAnswerRef) => void
  loaded: (id: string) => boolean
}) {
  return pieces.map((piece, i) => {
    const thing = thingOf(piece, refs)
    if (!thing) return piece.text
    if (!loaded(thing.id))
      return (
        <span key={i} title={NOT_LOADED}>
          {piece.text}
        </span>
      )
    return (
      <button
        key={i}
        type="button"
        onClick={() => open(thing)}
        className="rounded-sm text-primary underline underline-offset-2 outline-none hover:text-primary-hover focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        {piece.text}
      </button>
    )
  })
}

function withoutLabel(line: AnswerLine): {
  label?: string
  pieces: AnswerPiece[]
} {
  const [first, ...rest] = line.pieces
  const label = line.item ? null : LABELLED.exec(first?.text ?? "")
  if (!label) return { pieces: line.pieces }
  return {
    label: label[1],
    pieces: [{ ...first, text: first.text.slice(label[0].length) }, ...rest],
  }
}

/**
 * An answer's lines: those of a list together as one, and a line starting with
 * one of LABELS with that word set apart. `prefix` (the kind, "Inferred") opens
 * the first line, and stands alone above an answer that is only a list.
 */
function Lines({
  lines,
  draw,
  prefix,
}: {
  lines: readonly AnswerLine[]
  draw: (pieces: readonly AnswerPiece[]) => ReactNode
  prefix?: ReactNode
}) {
  const blocks: AnswerLine[][] = []
  for (const line of lines) {
    const last = blocks.at(-1)
    if (line.item && last?.[0].item) last.push(line)
    else blocks.push([line])
  }
  return (
    <div className="flex flex-col gap-1 type-ui-sm">
      {prefix && lines[0]?.item && <p>{prefix}</p>}
      {blocks.map((block, i) => {
        if (block[0].item)
          return (
            <ul key={i} className="flex list-disc flex-col gap-0.5 pl-5">
              {block.map((line, j) => (
                <li key={j}>{draw(line.pieces)}</li>
              ))}
            </ul>
          )
        const { label, pieces } = withoutLabel(block[0])
        return (
          <p key={i}>
            {i === 0 && prefix}
            {label && (
              <>
                <span className="type-ui-sm-medium text-muted-foreground">
                  {label}
                </span>
                {" · "}
              </>
            )}
            {draw(pieces)}
          </p>
        )
      })}
    </div>
  )
}

/** A claim's state as Studio shows it everywhere: a coloured badge with its word. */
const STATE_BADGE: Record<
  string,
  { word: string; variant: "cited" | "ai" | "destructive" }
> = {
  accepted: { word: "Cited", variant: "cited" },
  candidate: { word: "Proposed", variant: "ai" },
  rejected: { word: "Rejected", variant: "destructive" },
}

/** What the source does for the claim, in Studio's words ("Shown on", "States"). */
function roleLine(claim: AgentAnswerRef): string | null {
  const year = claim.as_of?.match(/^\d{4}/)?.[0]
  // No role, or one Studio has no words for yet: no line.
  if (!isCitationRole(claim.role)) return null
  switch (claim.role) {
    case "map_shows":
      return year ? `Shown on this map, as of ${year}` : "Shown on this map"
    case "map_omits":
      return year ? `Not on this map, as of ${year}` : "Not on this map"
    case "states":
      return "States it"
    case "confirms":
      return "Confirms it"
    default:
      return assertNever(claim.role)
  }
}

/**
 * A source a statement rests on, as AI Elements' Inline Citation: the pill
 * opens the claim it was cited for; hovering it shows what the source does for
 * the claim, the source, the passage it quotes, the claim's state, and a link to
 * the source, without leaving the chat.
 */
/** The source Studio saves a hand-typed value under (data/store/write-edits.ts). */

function SourceCitation({
  source,
  claim,
  open,
}: {
  source: string
  claim: AgentAnswerRef
  open: (ref: AgentAnswerRef) => void
}) {
  // A value typed into Studio's Edit form is saved under the source "Studio
  // edit", because every value needs one. It is not a citation and is not shown
  // as one: nothing was cited.
  const byHand = source === BY_HAND_SOURCE
  const shown = byHand ? "Entered by hand" : source
  const state = claim.status && !byHand ? STATE_BADGE[claim.status] : undefined
  const role = byHand
    ? "Entered by hand in Studio. No source is cited."
    : roleLine(claim)
  const link =
    "type-ui-xs-medium text-primary underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50 rounded-sm"
  return (
    <HoverCard>
      <HoverCardTrigger
        delay={150}
        closeDelay={100}
        render={
          <button
            type="button"
            aria-label={
              byHand
                ? "Entered by hand, open it"
                : `Open the citation, from ${source}`
            }
            onClick={() => open(claim)}
            className="max-w-full min-w-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          />
        }
      >
        {/* A long source shortens; the hover card has it whole. */}
        <Badge
          variant="secondary"
          className="max-w-full hover:bg-secondary-hover"
        >
          <Icon name="source" data-icon="inline-start" />
          <span className="truncate">{shown}</span>
        </Badge>
      </HoverCardTrigger>
      <HoverCardContent className="flex w-80 flex-col gap-2.5">
        <div className="flex flex-col gap-1">
          {role && (
            <span className="flex items-center gap-1.5 type-ui-xs text-muted-foreground">
              <Icon name="source" className="size-3.5" />
              {role}
            </span>
          )}
          <span className="type-ui-sm-medium">{shown}</span>
        </div>
        {claim.quote && (
          <blockquote
            title={claim.quote}
            className="line-clamp-6 border-l-2 border-border pl-2 type-ui-xs"
          >
            “{claim.quote}”
          </blockquote>
        )}
        {(state || claim.label) && (
          <div className="flex items-center gap-1.5">
            {state && <Badge variant={state.variant}>{state.word}</Badge>}
            {claim.label && (
              <span className="type-ui-xs text-muted-foreground">
                {claim.label}
              </span>
            )}
          </div>
        )}
        <div className="flex items-center gap-3 border-t border-border-subtle pt-2">
          <button type="button" onClick={() => open(claim)} className={link}>
            {byHand ? "Open it" : "Open the citation"}
          </button>
          {claim.url && (
            <a
              href={claim.url}
              target="_blank"
              rel="noreferrer"
              className={link}
            >
              Open the source
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
        </div>
      </HoverCardContent>
    </HoverCard>
  )
}

function KindPrefix({
  kind,
  prefix,
}: {
  kind: AgentStatement["kind"]
  prefix: string
}) {
  const means = STATEMENT_KINDS[kind].means
  const grey = "type-ui-sm-medium text-muted-foreground"
  if (!means) return <span className={grey}>{prefix} · </span>
  return (
    <>
      <Tooltip>
        <TooltipTrigger
          render={
            <span
              tabIndex={0}
              className={`${grey} rounded-sm underline decoration-dotted underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-ring/50`}
            />
          }
        >
          {prefix}
        </TooltipTrigger>
        <TooltipContent className="max-w-64">{means}</TooltipContent>
      </Tooltip>
      <span className={grey}> · </span>
    </>
  )
}

export function AgentStatementView({
  statement,
  name,
  open,
  subject,
}: {
  statement: AgentStatement
  name: (id: string) => string | null
  open: (ref: AgentAnswerRef) => void
  /** The one thing the question was about: the sentence calls it "it". */
  subject?: string
}) {
  const propose = use(ProposeFinding)
  const part = partFor(statement)
  switch (part.part) {
    case "change-card":
      return (
        <Waits id={part.offer.id}>
          <AgentChangeCard title={part.title} offer={part.offer} />
        </Waits>
      )
    case "search-card":
      return (
        <Waits id={part.offer.id}>
          <AgentSearchCard title={part.title} offer={part.offer} />
        </Waits>
      )
    case "edit-line":
      return (
        <AgentEditOffer text={part.text} note={part.note} offer={part.offer} />
      )
    case "view-line":
      return <AgentFoundSet change={part.change} />
    case "way-on":
      return (
        <AgentNextStep
          line={part.line}
          note={part.note}
          ways={part.ways}
          open={open}
        />
      )
    case "notice":
      return <AgentNotice statement={statement} />
    case "widget":
      return <AgentWidget spec={part.spec} />
    case "sentence":
      break
    default:
      assertNever(part)
  }
  const prefix = STATEMENT_KINDS[statement.kind].prefix
  // Only what Studio has loaded can be opened.
  const loaded = (id: string) => name(id) !== null
  const lines = linesOf(statement, name)
  const linked = new Set(
    lines.flatMap((line) =>
      line.pieces.map((piece) => thingOf(piece, statement.refs)?.id)
    )
  )
  // One pill per source; a claim with none says so.
  const sources = new Map<string, AgentAnswerRef>()
  for (const ref of statement.refs) {
    if (ref.type !== "claim") continue
    const key = ref.source ?? "No source recorded"
    if (!sources.has(key)) sources.set(key, ref)
  }
  // A section or link the sentence does not name still opens from below it.
  const others = statement.refs.filter(
    (ref) =>
      (ref.type === "feature" &&
        ref.id !== subject &&
        !linked.has(ref.id) &&
        loaded(ref.id)) ||
      ref.type === "link"
  )
  return (
    <div className="flex flex-col gap-1" data-kind={statement.kind}>
      <Lines
        lines={lines}
        draw={(pieces) => (
          <Pieces
            pieces={pieces}
            refs={statement.refs}
            open={open}
            loaded={loaded}
          />
        )}
        prefix={prefix && <KindPrefix kind={statement.kind} prefix={prefix} />}
      />
      {statement.way && statement.way.length > 0 && (
        <AgentNextStep ways={statement.way} open={open} />
      )}
      {statement.finding && (
        <Waits id={statement.finding.handle}>
          <AgentFindingCard
            finding={statement.finding}
            onPropose={propose ?? undefined}
          />
        </Waits>
      )}
      {(sources.size > 0 || others.length > 0) && (
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          {[...sources].map(([source, ref]) => (
            <SourceCitation
              key={source}
              source={source}
              claim={ref}
              open={open}
            />
          ))}
          {others.map((ref) => {
            const label =
              (ref.type === "feature" ? name(ref.id) : null) ??
              ref.label ??
              "Open"
            return (
              <button
                key={`${ref.type}:${ref.id}`}
                type="button"
                onClick={() => open(ref)}
                className="flex items-center gap-1 rounded-sm type-ui-xs-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <Icon name="line" className="size-3" />
                {label}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
