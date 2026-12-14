import type { ReactNode } from "react"

import { AppMark } from "@/components/app-mark"
import { Icon } from "@/components/icons/icon"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import type { WidgetMeta, WidgetSpec } from "@/data/agent/widget-spec"
import { cn } from "@/lib/utils"

import { TOOLS } from "./tool-words"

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
  onMeta,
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
  /** A choice in the head's switch. */
  onMeta?: (option: string) => void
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
        "flex w-full flex-col overflow-hidden rounded-lg border border-border bg-background",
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
        {spec.meta && state !== "loading" ? (
          <Meta meta={spec.meta} onChoose={onMeta} />
        ) : null}
      </header>
      {state === "loading" ? (
        <div className="flex flex-col gap-2 px-2.5 pb-2.5">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ) : (
        <div className="flex flex-col gap-3 pb-2.5">{children}</div>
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
  return (
    <div role="radiogroup" aria-label="Show" className="flex shrink-0 gap-0.5">
      {meta.options.map((option) => {
        const chosen = option === meta.chosen
        return (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={chosen}
            onClick={() => onChoose?.(option)}
            className={cn(
              "rounded-sm px-1.5 py-0.5 type-label transition-colors duration-150 ease-out outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
              chosen
                ? "bg-input text-strong-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {option}
          </button>
        )
      })}
    </div>
  )
}
