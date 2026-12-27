import type { ReactNode } from "react"

import { Icon, type IconName } from "@/components/icons/icon"

/** A button or a link inside a card that reads as words. */
export const LINK =
  "rounded-sm type-label text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"

/**
 * The frame both citation cards share (Figma `132:433`): a head with the
 * tool's tile, the title and a word on the right; a body; a band at the foot
 * with a line and the buttons. The widget shell's look, with a status word in
 * place of a count.
 */
export function CardFrame({
  icon,
  title,
  status,
  foot,
  footNote,
  children,
}: {
  /** The tile's icon: search for a search, source for a found source. */
  icon: IconName
  /** "Find a source: Owner", "Source found". */
  title: string
  /** The word on the right: "Waits for you", "1:12", a StatusWord. */
  status?: ReactNode
  /** The buttons at the foot, quiet first. */
  foot?: ReactNode
  /** The line at the foot: "Nothing runs until you press Search". */
  footNote?: ReactNode
  children: ReactNode
}) {
  return (
    <section
      aria-label={title}
      className="flex w-full flex-col overflow-hidden rounded-lg border border-border bg-background"
    >
      <header className="flex items-center gap-2 px-2.5 py-2">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-agent-working-subtle text-agent-working">
          <Icon name={icon} />
        </span>
        <h3 className="min-w-0 flex-1 truncate type-body-strong text-strong-foreground">
          {title}
        </h3>
        {status ? (
          <span className="shrink-0 type-label text-muted-foreground tabular-nums">
            {status}
          </span>
        ) : null}
      </header>
      <div className="flex flex-col gap-3 px-2.5 pb-2.5">{children}</div>
      {foot || footNote ? (
        <footer className="flex min-h-10 items-center gap-2 border-t border-border-subtle bg-band px-2.5 py-1.5">
          <span className="min-w-0 flex-1 type-micro text-muted-foreground">
            {footNote}
          </span>
          {foot ? (
            <span className="flex shrink-0 items-center gap-1.5">{foot}</span>
          ) : null}
        </footer>
      ) : null}
    </section>
  )
}

/** A small heading inside a card: GIVEN, WHERE, IN THIS ORDER. */
export function CardHeading({ children }: { children: ReactNode }) {
  return (
    <h4 className="type-micro-strong tracking-wide text-muted-foreground uppercase">
      {children}
    </h4>
  )
}
