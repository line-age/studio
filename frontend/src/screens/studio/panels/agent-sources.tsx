import {
  createContext,
  use,
  useState,
  type Dispatch,
  type ReactElement,
  type ReactNode,
  type SetStateAction,
} from "react"

import { Icon } from "@/components/icons/icon"
import { Badge } from "@/components/ui/badge"
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card"
import {
  ATTRIBUTE_LABEL,
  type AgentAnswerRef,
  type AgentStatement,
} from "@/data/agent/answer"
import { linesOf } from "@/data/agent/answer-lines"
import {
  sourcesOf,
  type AnswerSource,
  type AnswerSources,
} from "@/data/agent/answer-sources"
import { isCitationRole } from "@/data/schema"
import { assertNever } from "@/lib/assert-never"
import { cn } from "@/lib/utils"

import { partFor } from "./statement-kinds"

const LISTED = 3

const ShownSources = createContext<{
  sources: AnswerSources
  pointed: string | null
  point: Dispatch<SetStateAction<string | null>>
} | null>(null)

type NameOf = (id: string) => string | null
type Open = (ref: AgentAnswerRef) => void

export function AgentSources({
  statements,
  name,
  open,
  children,
}: {
  statements: readonly AgentStatement[]
  name: NameOf
  open: Open
  children: ReactNode
}) {
  const [pointed, point] = useState<string | null>(null)
  const sources = sourcesOf(
    statements
      .filter((statement) => partFor(statement).part === "sentence")
      .map((statement) => ({ statement, lines: linesOf(statement, name) }))
  )
  return (
    <ShownSources value={{ sources, pointed, point }}>
      {children}
      {sources.numbered.length + sources.byHand.length > 0 && (
        <SourceList sources={sources} open={open} />
      )}
    </ShownSources>
  )
}

export function SourceNumbers({
  claims,
  open,
}: {
  claims: readonly AgentAnswerRef[]
  open: Open
}) {
  const numbered = use(ShownSources)?.sources.numbered ?? []
  const here = numbered.flatMap((source) => {
    const claim = claims.find((c) => c.source === source.source)
    return claim ? [{ ...source, claim }] : []
  })
  if (here.length === 0) return null
  return (
    <span className="ml-1 inline-flex gap-0.5 align-middle">
      {here.map((source) => (
        <SourceCard key={source.source} source={source}>
          <button
            type="button"
            aria-label={`Source ${source.number}, ${source.source}`}
            onClick={() => open(source.claim)}
            className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <SourceNumber source={source} boxed />
          </button>
        </SourceCard>
      ))}
    </span>
  )
}

function SourceNumber({
  source,
  boxed = false,
}: {
  source: AnswerSource
  boxed?: boolean
}) {
  const pointed = use(ShownSources)?.pointed === source.source
  return (
    <span
      data-pointed={pointed || undefined}
      className={cn(
        "flex h-4 min-w-4 shrink-0 items-center justify-center rounded-sm type-micro-strong tabular-nums",
        boxed && "px-1",
        pointed
          ? "bg-strong-foreground text-background"
          : ["text-muted-foreground", boxed && "bg-hover"]
      )}
    >
      {source.number}
    </span>
  )
}

const ROW =
  "flex max-w-full items-start gap-1 rounded-sm text-left type-label outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"

function SourceList({
  sources: { numbered, byHand },
  open,
}: {
  sources: AnswerSources
  open: Open
}) {
  const [all, setAll] = useState(false)
  const count = numbered.length + byHand.length
  const most = all || count <= LISTED + 1 ? count : LISTED
  const listed = numbered.slice(0, most)
  const listedByHand = byHand.slice(0, most - listed.length)
  const more = count - most
  return (
    <section aria-label="Sources" className="flex flex-col gap-0.5">
      <p aria-hidden className="type-meta text-muted-foreground">
        Sources
      </p>
      <ul className="flex flex-col gap-0.5">
        {listed.map((source) => {
          const [title, ...where] = source.source.split(", ")
          return (
            <li key={source.source}>
              <SourceCard source={source}>
                <button
                  type="button"
                  onClick={() => open(source.claim)}
                  className={cn(ROW, "text-foreground")}
                >
                  <SourceNumber source={source} />{" "}
                  <span className="min-w-0">
                    {title}
                    {where.length > 0 && (
                      <span className="text-muted-foreground">
                        {`, ${where.join(", ")}`}
                      </span>
                    )}
                  </span>
                </button>
              </SourceCard>
            </li>
          )
        })}
        {listedByHand.map((claim) => (
          <li key={claim.id}>
            <button
              type="button"
              onClick={() => open(claim)}
              className={cn(ROW, "pl-5 text-muted-foreground")}
            >
              {`${ATTRIBUTE_LABEL[claim.attribute ?? ""] ?? "Value"} of ${claim.label ?? "it"}, entered by hand`}
            </button>
          </li>
        ))}
      </ul>
      {more > 0 && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="ml-5 self-start rounded-sm type-label text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          {`${more} more sources`}
        </button>
      )}
    </section>
  )
}

const STATE: Record<
  string,
  { word: string; variant: "cited" | "ai" | "destructive" }
> = {
  accepted: { word: "Cited", variant: "cited" },
  candidate: { word: "Proposed", variant: "ai" },
  rejected: { word: "Rejected", variant: "destructive" },
}

function roleLine(claim: AgentAnswerRef): string | null {
  const year = claim.as_of?.match(/^\d{4}/)?.[0]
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

function SourceCard({
  source: { source, claim },
  children,
}: {
  source: AnswerSource
  children: ReactElement
}) {
  const point = use(ShownSources)?.point
  const state = claim.status ? STATE[claim.status] : undefined
  const role = roleLine(claim)
  return (
    <HoverCard
      onOpenChange={(on) =>
        point?.((now) => (on ? source : now === source ? null : now))
      }
    >
      <HoverCardTrigger delay={150} closeDelay={100} render={children} />
      <HoverCardContent align="start" className="flex w-80 flex-col gap-2">
        {claim.quote && (
          <blockquote
            title={claim.quote}
            className="line-clamp-6 type-ui-sm text-strong-foreground"
          >
            “{claim.quote}”
          </blockquote>
        )}
        <div className="flex items-start gap-1.5 type-label text-muted-foreground">
          <Icon name="source" className="mt-0.5 size-3.5 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block">{source}</span>
            {role && <span className="block">{role}</span>}
          </span>
          {state && <Badge variant={state.variant}>{state.word}</Badge>}
        </div>
        {claim.url && (
          <a
            href={claim.url}
            target="_blank"
            rel="noreferrer"
            className="self-start rounded-sm type-label-strong text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            Open the page
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}
      </HoverCardContent>
    </HoverCard>
  )
}
