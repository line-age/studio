import { createContext, Fragment, use, type ReactNode } from "react"

import { Icon } from "@/components/icons/icon"
import { InlineReference } from "@/components/inline-reference"
import { StatusLabel } from "@/components/status-label"
import { assertNever } from "@/lib/assert-never"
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

import { AgentFoundSet } from "./agent-found-set"
import { AgentChangeCard } from "./agent-change-card"
import { AgentEditOffer } from "./agent-edit-offer"
import { AgentFindingCard } from "./agent-finding"
import { AgentNotice } from "./agent-notice"
import { AgentSearchCard } from "./agent-search-card"
import { AgentNextStep } from "./agent-next-step"
import { SourceNumbers } from "./agent-sources"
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
 *  - a section or pipeline the sentence names: the white pill in the text;
 *  - a value read from the data: strong; Unknown and proposed in their colours;
 *  - what a line rests on: its sources' numbers right after it (agent-sources).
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

export interface Things {
  isPipeline: (id: string) => boolean
  point: (id: string | null) => void
}

function AnswerPieceView({
  piece,
  refs,
  open,
  loaded,
  things,
}: {
  piece: AnswerPiece
  refs: readonly AgentAnswerRef[]
  open: (ref: AgentAnswerRef) => void
  loaded: (id: string) => boolean
  things?: Things
}) {
  switch (piece.kind) {
    case "words":
      return piece.text
    case "value":
      return (
        <span className="type-ui-sm-medium text-strong-foreground">
          {piece.text}
        </span>
      )
    case "unknown":
      return (
        <StatusLabel status="unknown" size="sm">
          {piece.text}
        </StatusLabel>
      )
    case "proposed":
      return <span className="text-state-proposed">{piece.text}</span>
    case "thing": {
      const thing = thingOf(piece, refs)
      if (!thing) return piece.text
      if (!loaded(thing.id)) return <span title={NOT_LOADED}>{piece.text}</span>
      return (
        <InlineReference
          icon={things?.isPipeline(thing.id) ? "branch" : "section"}
          name={piece.text}
          onPress={() => open(thing)}
          onPoint={(on) => things?.point(on ? thing.id : null)}
        />
      )
    }
    default:
      return assertNever(piece.kind)
  }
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
    <div className="flex flex-col gap-1 type-ui-sm leading-6">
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
  things,
}: {
  statement: AgentStatement
  name: (id: string) => string | null
  open: (ref: AgentAnswerRef) => void
  /** The one thing the question was about: the sentence calls it "it". */
  subject?: string
  things?: Things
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
        draw={(pieces) =>
          pieces.map((piece, i) => (
            <Fragment key={i}>
              <AnswerPieceView
                piece={piece}
                refs={statement.refs}
                open={open}
                loaded={loaded}
                things={things}
              />
              <SourceNumbers
                claims={piece.sources.flatMap((at) => statement.refs[at] ?? [])}
                open={open}
              />
            </Fragment>
          ))
        }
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
      {others.length > 0 && (
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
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
