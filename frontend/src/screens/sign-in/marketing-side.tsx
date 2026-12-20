import { AppMark } from "@/components/app-mark"
import { Attachment } from "@/components/attachment"
import { Icon } from "@/components/icons/icon"
import { Button } from "@/components/ui/button"
import { YourMessage } from "@/components/your-message"

import basemap from "./assets/basemap.svg"
import { PersonCursor } from "./person-cursor"

/*
 * The dark half of the sign-in page (Figma "A2. Marketing view", `28:2337`):
 * a headline, one line under it, and Studio at work on an invented map: one
 * line with a section of it selected, the Agent finding an owner, and two
 * invented people's pointers hovering over it. Everything on it is invented;
 * the Agent is drawn with the app's own parts (Attachment, YourMessage),
 * with small copies of the search card, the message box and the map's
 * SelectionBar. Nothing in it can be pressed or reached (`inert`), so the
 * picture is hidden from assistive technology and only the words are read.
 * The basemap is our own drawing, so it owes no map credit. Hidden on
 * narrow screens. The headline and its line are a first wording (Plan
 * `32:747`).
 */

/** The one line on the map, in three parts: before, the selected section, after. */
const LINE = {
  before: "M0 112C120 130 200 170 249 215",
  section: "M249 215C320 280 380 360 439 395",
  after: "M439 395C540 455 650 480 784 525",
}

/**
 * The search, a smaller copy of the app's search card while it runs (Figma
 * `132:774`): the mark, what it looks for, the time, where it is reading and
 * how far it is.
 */
function SearchAtWork() {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border bg-background px-2.5 py-2">
      <div className="flex items-center gap-2">
        <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-agent-working-subtle text-agent-working">
          <AppMark state="thinking" fit="icon" className="size-3.5" />
        </span>
        <span className="min-w-0 flex-1 truncate type-label-strong text-strong-foreground">
          Finding a source: Owner
        </span>
        <span className="type-label text-muted-foreground tabular-nums">
          0:42
        </span>
      </div>
      <p className="truncate type-label text-agent-working">
        Reading the corpus · passage 3 of 12
      </p>
      <div className="h-1 overflow-hidden rounded-full bg-border-subtle">
        <div className="h-full w-1/4 rounded-full bg-agent-working" />
      </div>
    </div>
  )
}

/** The map's SelectionBar as the app draws it, for the one selected section. */
function AskBar() {
  return (
    <div className="absolute top-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-xl border bg-background py-1 pr-1.5 pl-3 whitespace-nowrap shadow-float">
      <span className="type-label-strong text-strong-foreground">
        1 section selected
      </span>
      <Button size="sm">
        <Icon name="ask" />
        Ask
      </Button>
    </div>
  )
}

function AgentAtWork() {
  return (
    <div className="absolute bottom-6 left-6 flex w-76 flex-col overflow-hidden rounded-xl border border-border-subtle bg-card shadow-float">
      <div className="flex flex-col gap-2.5 px-3 pt-3 pb-2">
        <div className="flex flex-col items-end gap-1.5">
          <Attachment title="Pell Creek to Orrin" meta="GS-0413" />
          <YourMessage>Who owned this section in 1953?</YourMessage>
        </div>
        <p className="flex items-center gap-2 type-label text-muted-foreground">
          <Icon name="ask" className="size-3.5 shrink-0" />
          Read the section and its facts
        </p>
        <SearchAtWork />
      </div>
      <div className="m-2 mt-1 flex items-center gap-2 rounded-xl border border-border bg-card py-1.5 pr-1.5 pl-3">
        <span className="min-w-0 flex-1 truncate type-label text-muted-foreground">
          Ask anything, @ for a section
        </span>
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Icon name="arrow-up" className="size-3.5" />
        </span>
      </div>
    </div>
  )
}

const ENDS = [
  { left: "31.8%", top: "34.5%" },
  { left: "56%", top: "63.3%" },
]

export function MarketingSide() {
  return (
    <section
      aria-labelledby="sign-in-marketing"
      className="relative min-w-0 flex-1 overflow-hidden bg-dark max-lg:hidden"
    >
      <h2
        id="sign-in-marketing"
        className="absolute top-16 left-14 w-150 type-display text-primary-foreground"
        // The redesign's text/hero (32 on 38): no utility for it yet.
        style={{ fontSize: 32, lineHeight: "38px", letterSpacing: "-0.48px" }}
      >
        The studio for traced network data.
      </h2>
      <p className="absolute top-28 left-14 w-117.5 type-body text-off-foreground">
        Review traces, manage their facts and sources, and work with the Agent.
      </p>
      <div aria-hidden="true" inert>
        <div className="absolute top-42.5 right-0 bottom-0 left-14 overflow-hidden rounded-tl-xl shadow-float">
          <img
            src={basemap}
            alt=""
            className="absolute inset-0 size-full object-cover"
          />
          <svg
            viewBox="0 0 784 624"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full"
            fill="none"
            strokeLinecap="round"
          >
            <path
              d={LINE.before}
              className="stroke-map-line"
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
            <path
              d={LINE.after}
              className="stroke-map-line"
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
            <path
              d={LINE.section}
              className="stroke-map-selected"
              strokeWidth={9}
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {ENDS.map((at) => (
            <span
              key={at.left}
              className="absolute size-2.5 -translate-1/2 rounded-full border-2 border-map-selected bg-card"
              style={at}
            />
          ))}
          <span className="absolute right-3 bottom-2 type-micro whitespace-nowrap text-foreground">
            Invented map and sample data
          </span>
          <AskBar />
          <div className="absolute" style={{ left: "45%", top: "36%" }}>
            <PersonCursor name="Julia" tone="rose" x={0} y={0} />
          </div>
          <div className="absolute" style={{ left: "66%", top: "80%" }}>
            <PersonCursor
              name="Jacob"
              tone="teal"
              x={0}
              y={0}
              seconds={8}
              delay={3}
            />
          </div>
        </div>
        <AgentAtWork />
      </div>
    </section>
  )
}
