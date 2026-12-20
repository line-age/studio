import { AgentHeader } from "@/components/agent-header"
import { AppMark } from "@/components/app-mark"
import { WaitingRow } from "@/components/waiting-row"
import { YourMessage } from "@/components/your-message"

import basemap from "./assets/basemap.svg"
import { PersonCursor } from "./person-cursor"

/*
 * The dark half of the sign-in page (Figma "A2. Marketing view", `28:2337`):
 * a headline, one line under it, and Studio at work on an invented map: one
 * line with a section of it selected, the Agent finding an owner, and two
 * invented people's pointers hovering over it. Everything on it is invented;
 * the Agent is drawn with the app's own parts (AgentHeader, YourMessage,
 * WaitingRow) and a small copy of the search card. Nothing in it can be
 * pressed or reached (`inert`), so the picture is hidden from assistive
 * technology and only the words are read. The basemap is our own drawing,
 * so it owes no map credit. Hidden on narrow screens. The headline and its
 * line are a first wording (Plan `32:747`).
 */

/** The one line on the map, in three parts: before, the selected section, after. */
const LINE = {
  before: "M0 112C120 130 200 170 249 215",
  section: "M249 215C320 280 380 360 439 395",
  after: "M439 395C540 455 650 480 784 525",
}

/**
 * The search, drawn as the app's search card is while it runs (Figma
 * `132:774`): the mark, what it looks for, the time, the section and its
 * years, then the corpus being read, its latest lines and how far it is.
 */
function SearchAtWork() {
  return (
    <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-background px-2.5 py-2">
      <div className="flex items-center gap-2">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-agent-working-subtle text-agent-working">
          <AppMark state="searching" fit="icon" className="size-4" />
        </span>
        <span className="min-w-0 flex-1 truncate type-body-strong text-strong-foreground">
          Finding a source: Owner
        </span>
        <span className="type-label text-muted-foreground tabular-nums">
          0:42
        </span>
      </div>
      <p className="flex items-baseline gap-2 border-b border-border-subtle pb-2.5 type-label">
        <span className="type-label-strong text-strong-foreground">
          Pell Creek to Orrin
        </span>
        <span className="text-muted-foreground">1947 to 1953 · 3 towns</span>
      </p>
      <div className="flex gap-2">
        <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border-2 border-agent-working">
          <span className="size-1.5 rounded-full bg-agent-working" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-baseline gap-2 type-label">
            <span className="type-label-strong text-agent-working">
              The corpus
            </span>
            <span className="flex-1" />
            <span className="text-muted-foreground tabular-nums">
              passage 3 of 12
            </span>
          </span>
          <span className="type-label text-muted-foreground">
            Read a trade journal, 1953
          </span>
          <span className="type-label text-agent-working">
            Checking a passage that names Adair Gas Co.
          </span>
        </div>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-border-subtle">
        <div className="h-full w-1/4 rounded-full bg-agent-working" />
      </div>
    </div>
  )
}

function AgentAtWork() {
  return (
    <div
      inert
      className="absolute top-120 left-6 flex w-88 flex-col overflow-hidden rounded-xl border border-border-subtle bg-card shadow-float"
    >
      <div className="border-b border-border-subtle">
        <AgentHeader title="Who owned Pell Creek to Orrin?" />
      </div>
      <div className="flex flex-col gap-2.5 px-3 pt-2 pb-3">
        <YourMessage>Who owned this section in 1953?</YourMessage>
        <SearchAtWork />
        <WaitingRow
          title="Owner: Adair Gas Co."
          detail="Trade journal, 1953 · p. 88 · how sure 0.85"
          action="Propose"
          onAction={() => {}}
          refuse="Decline"
          onRefuse={() => {}}
        />
      </div>
    </div>
  )
}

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
      <div aria-hidden="true">
        <div className="absolute top-42.5 left-14 h-156 w-196 overflow-hidden rounded-xl shadow-float">
          <img
            src={basemap}
            alt=""
            className="absolute inset-0 size-full object-cover"
          />
          <svg
            viewBox="0 0 784 624"
            className="absolute inset-0 size-full"
            fill="none"
            strokeLinecap="round"
          >
            <path d={LINE.before} className="stroke-map-line" strokeWidth={2} />
            <path d={LINE.after} className="stroke-map-line" strokeWidth={2} />
            <path
              d={LINE.section}
              className="stroke-map-selected"
              strokeWidth={9}
            />
            {[
              [249, 215],
              [439, 395],
            ].map(([cx, cy]) => (
              <circle
                key={cx}
                cx={cx}
                cy={cy}
                r={4}
                strokeWidth={2}
                className="fill-card stroke-map-selected"
              />
            ))}
          </svg>
          <span className="absolute bottom-2 left-135 type-micro whitespace-nowrap text-foreground">
            Invented map and sample data
          </span>
        </div>
        <AgentAtWork />
        <PersonCursor name="Julia" tone="rose" x={370} y={372} />
        <PersonCursor
          name="Jacob"
          tone="teal"
          x={520}
          y={706}
          seconds={8}
          delay={3}
        />
      </div>
    </section>
  )
}
