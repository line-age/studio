import { AppMark } from "@/components/app-mark"
import { Icon } from "@/components/icons/icon"

import basemap from "./assets/basemap.svg"
import { PersonCursor } from "./person-cursor"

/*
 * The dark half of the sign-in page (Figma "A2. Marketing view", `28:2337`):
 * a headline, one line under it, and Studio at work on an invented map: one
 * line with a section of it selected, that section's card, the Agent
 * finding an owner, and two invented people's pointers resting and drifting a little over it. Everything on it is invented and drawn from the
 * library's look (SectionCard `6:204`, YourMessage `8:790`, WorkingLine
 * `8:902`, WaitingRow `8:892`); nothing in it can be pressed, so the picture
 * is hidden from assistive technology and only the words are read. The
 * basemap is our own drawing, so it owes no map credit. Hidden on narrow
 * screens. The headline and its line are a first wording (Plan `32:747`).
 */

/** The one line on the map, in three parts: before, the selected section, after. */
const LINE = {
  before: "M0 112C120 130 200 170 249 215",
  section: "M249 215C320 280 380 360 439 395",
  after: "M439 395C540 455 650 480 784 525",
}

/** The section card's facts, invented. */
const FIELDS: readonly {
  label: string
  value?: string
  kind?: "value" | "link" | "unknown"
}[] = [
  { label: "Code", value: "GS-0413" },
  { label: "Pipeline", value: "Harlow to Dunmere trunk", kind: "link" }, // words: an invented natural gas picture, before any network is chosen
  { label: "Owner", value: "Harlow Gas Company" },
  { label: "Operator", kind: "unknown" },
  { label: "Diameter", value: "16 in" }, // words: an invented natural gas picture, before any network is chosen
  { label: "First seen", value: "1947" },
  { label: "Last seen", kind: "unknown" },
  { label: "Length", value: "38 km" },
]

/** One fact on the section card: a small label over its value. */
function CardField({
  label,
  value,
  kind = "value",
}: {
  label: string
  value?: string
  kind?: "value" | "link" | "unknown"
}) {
  return (
    <div className="flex flex-col gap-px whitespace-nowrap">
      <span className="type-meta text-muted-foreground">{label}</span>
      {kind === "unknown" ? (
        <span className="type-label-strong text-state-unknown-foreground underline decoration-dotted">
          Unknown
        </span>
      ) : (
        <span
          className={
            kind === "link"
              ? "type-label-strong text-primary"
              : "type-label-strong text-strong-foreground"
          }
        >
          {value}
        </span>
      )}
    </div>
  )
}

function SectionCard() {
  return (
    <div className="absolute top-48.5 left-126 flex w-58 flex-col gap-1.75 rounded-xl border border-border-subtle bg-card px-3 py-2.5 shadow-float">
      <div className="flex items-center gap-1.5">
        <span className="flex-1 truncate type-title text-strong-foreground">
          Pell Creek to Orrin
        </span>
        <Icon name="panel-right" className="size-4 text-foreground" />
        <Icon name="close" className="size-4 text-foreground" />
      </div>
      {FIELDS.map((field) => (
        <CardField key={field.label} {...field} />
      ))}
    </div>
  )
}

function AgentAtWork() {
  return (
    <div className="absolute top-148 left-6 flex w-88.75 flex-col gap-2 rounded-xl border border-border-subtle bg-card p-3 shadow-float">
      <span className="type-micro-strong text-state-proposed">Agent</span>
      <span className="self-start rounded-2xl rounded-br-sm bg-primary px-3 py-1.5 type-body text-primary-foreground">
        Who owned this section in 1953?
      </span>
      <div className="flex items-center gap-1.75">
        <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-agent-working-subtle text-agent-working">
          <AppMark fit="icon" className="size-4" />
        </span>
        <span className="flex-1 truncate type-body-strong text-primary">
          Searching the web · source 3 of 5..
        </span>
        <span className="type-label whitespace-nowrap text-muted-foreground">
          (esc to cancel)
        </span>
      </div>
      <div className="flex items-center gap-1.75 rounded-lg border border-border bg-card py-1.75 pr-1.5 pl-3">
        <div className="flex min-w-0 flex-1 flex-col gap-px">
          <span className="type-body text-foreground">
            Owner: Adair Gas Co.
          </span>
          <span className="type-label text-muted-foreground">
            Trade journal, 1953 · p. 88 · how sure 0.85
          </span>
        </div>
        <span className="type-label text-muted-foreground">Decline</span>
        <span className="flex h-control-xs items-center gap-1.5 rounded-lg border border-border bg-card px-2 type-label-strong text-strong-foreground">
          <Icon name="arrow-up" className="size-3.5 rotate-90" />
          Propose
        </span>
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
        <SectionCard />
        <AgentAtWork />
        <PersonCursor
          name="Julia"
          tone="rose"
          seconds={22}
          path="M345 360C362 352 380 362 392 380C400 394 396 410 384 418"
        />
        <PersonCursor
          name="Jacob"
          tone="teal"
          seconds={26}
          delay={9}
          path="M468 700C488 712 512 716 536 708C548 703 556 694 560 684"
        />
      </div>
    </section>
  )
}
