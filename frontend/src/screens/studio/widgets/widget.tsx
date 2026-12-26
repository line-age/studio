import type { ReactNode } from "react"

import { AppMark } from "@/components/app-mark"
import { Icon } from "@/components/icons/icon"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import type { WidgetMeta, WidgetSpec } from "@/data/agent/widget-spec"
import { cn } from "@/lib/utils"

import { TOOLS } from "./tool-words"
import { useSwitchGlide } from "./use-switch-glide"

/** Where a widget is in its life (Figma `114:1422`, strips 1 and 6). */
export type WidgetState =
  /** The tool still runs: the tile holds the mark, lit in turn; the body waits. */
  | "loading"
  /** Drawn, and what it changed can be put back. */
  | "ready"
  /** Undone: folded to one line. */
  | "folded"
  /** Read again after a reload: Undo lived in its visit only. */
  | "past"

/**
 * One shell for every widget the Agent sends (Figma "One shell, nine blocks",
 * `115:1700`): a head with the tool's tile, a title and a count or a switch;
 * one to three blocks; a foot that says where it read from, Undo when it
 * changed what the person sees, and at most two actions, the last the next
 * step. The blocks are drawn by the caller (`WidgetBlocks`), so the shell
 * knows nothing of any tool's data.
 */
export function Widget({
  spec,
  state = "ready",
  onUndo,
  onAction,
  onPointAction,
  onMeta,
  count,
  arrive = false,
  children,
}: {
  /** What the tool sent: its title, head, source, undo and actions. */
  spec: Pick<
    WidgetSpec,
    "tool" | "title" | "meta" | "source" | "undo" | "actions"
  >
  state?: WidgetState
  /** Puts back what the widget changed; offered only while `ready`. */
  onUndo?: () => void
  /** A press on one of the foot's actions, by its id. */
  onAction?: (id: string) => void
  onPointAction?: (id: string | null) => void
  /** A choice in the head's switch. */
  onMeta?: (option: string) => void
  /** The whole, said in the head before the switch: "2,324 sections" (a donut's). */
  count?: string
  /**
   * Shown for the first time in this visit: the frame rises in, the tile's
   * icon cross-fades from the mark, the foot comes last (Figma `114:1422`).
   * Never for a widget the thread already held.
   */
  arrive?: boolean
  /** The blocks. */
  children?: ReactNode
}) {
  const tool = TOOLS[spec.tool]
  const { body, before: beforeSwitch } = useSwitchGlide<HTMLDivElement>(
    spec.meta?.kind === "switch" ? spec.meta.chosen : undefined
  )
  if (state === "folded") {
    return (
      <p className="flex animate-widget-fade items-center gap-2 type-label text-muted-foreground">
        <Icon name={tool.icon} className="text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate">{spec.title} · undone</span>
      </p>
    )
  }
  const undo = spec.undo && state === "ready" && onUndo
  return (
    <section
      aria-label={spec.title}
      aria-busy={state === "loading" || undefined}
      className={cn(
        // A container: its blocks follow the chat's width, not the window's
        // (`@md/widget:`). Capped where the chat's cards are, 560.
        "@container/widget flex w-full max-w-140 flex-col overflow-hidden rounded-lg border border-border bg-background",
        arrive && "animate-widget-arrive"
      )}
    >
      <header className="flex items-center gap-2 px-2.5 py-2">
        <span
          className="flex size-6 shrink-0 items-center justify-center rounded-md bg-agent-working-subtle text-agent-working"
          data-testid="tool-tile"
        >
          {state === "loading" ? (
            <AppMark state="thinking" fit="icon" className="size-4" />
          ) : (
            <Icon
              name={tool.icon}
              className={cn(arrive && "animate-widget-fade")}
            />
          )}
        </span>
        <h3 className="min-w-0 flex-1 truncate type-body-strong text-strong-foreground">
          {spec.title}
        </h3>
        {count && state !== "loading" ? (
          <span className="shrink-0 type-label text-muted-foreground">
            {count}
          </span>
        ) : null}
        {spec.meta && state !== "loading" ? (
          <Meta
            meta={spec.meta}
            onChoose={(option) => {
              beforeSwitch()
              onMeta?.(option)
            }}
          />
        ) : null}
      </header>
      {state === "loading" ? (
        <div className="flex flex-col gap-2 px-2.5 pb-2.5">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ) : (
        <div ref={body} className="flex flex-col gap-3 pb-2.5">
          {children}
        </div>
      )}
      {state !== "loading" ? (
        <footer
          className={cn(
            "flex min-h-9 items-center gap-1.5 border-t border-border-subtle bg-band py-1.5 pr-1.5 pl-2.5",
            arrive && "animate-widget-foot"
          )}
        >
          <p className="min-w-0 flex-1 type-micro text-muted-foreground">
            {spec.source}
          </p>
          {undo ? (
            <Button variant="ghost" size="sm" onClick={onUndo}>
              Undo
            </Button>
          ) : null}
          {spec.actions.slice(0, 2).map((action, i, shown) => (
            <Button
              key={action.id}
              variant={i === shown.length - 1 ? "outline" : "ghost"}
              size="sm"
              onClick={() => onAction?.(action.id)}
              onPointerEnter={() => onPointAction?.(action.id)}
              onPointerLeave={() => onPointAction?.(null)}
              onFocus={() => onPointAction?.(action.id)}
              onBlur={() => onPointAction?.(null)}
            >
              {action.label}
            </Button>
          ))}
        </footer>
      ) : null}
    </section>
  )
}

/** The head's right end: a count or word, or a switch of two or three. */
function Meta({
  meta,
  onChoose,
}: {
  meta: WidgetMeta
  onChoose?: (option: string) => void
}) {
  if (meta.kind === "count") {
    return (
      <span className="shrink-0 type-label text-muted-foreground">
        {meta.text}
      </span>
    )
  }
  const at = Math.max(0, meta.options.indexOf(meta.chosen))
  return (
    <div
      role="radiogroup"
      aria-label="Show"
      className="relative grid shrink-0 auto-cols-fr grid-flow-col rounded-md bg-input p-0.5"
    >
      {/* The white thumb slides to the new choice, 150 ms (Figma `114:1422`, strip 3). */}
      <span
        aria-hidden
        className="absolute inset-y-0.5 left-0.5 rounded-sm bg-background shadow-panel motion-safe:transition-transform motion-safe:duration-150 motion-safe:ease-out"
        style={{
          // The track's padding, 2 px a side, is one spacing step.
          width: `calc((100% - var(--spacing)) / ${meta.options.length})`,
          transform: `translateX(${at * 100}%)`,
        }}
      />
      {meta.options.map((option) => {
        const chosen = option === meta.chosen
        return (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={chosen}
            onClick={() => {
              if (!chosen) onChoose?.(option)
            }}
            className={cn(
              "relative rounded-sm px-2 py-0.5 transition-colors duration-150 ease-out outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
              chosen
                ? "type-label-strong text-strong-foreground"
                : "type-label text-muted-foreground hover:text-foreground"
            )}
          >
            {option}
          </button>
        )
      })}
    </div>
  )
}
