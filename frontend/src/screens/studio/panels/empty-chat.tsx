import { AgentIcon } from "@/components/agent-icon"

/** The empty chat (Figma section 28, board C 1): what to ask, and what a change does. */
export function EmptyChat() {
  return (
    <div className="flex flex-col gap-3">
      {/* The sparkle comes into view as the chat opens (Figma `365:3363`). */}
      <span className="flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <AgentIcon state="arrive" className="size-6" />
      </span>
      <p className="type-ui-sm-medium">
        Ask about what is on screen, or ask for a change.
      </p>
      <p className="type-ui-sm text-muted-foreground">
        I answer from what is saved and its sources. A change waits here in a
        row, and nothing is changed until you approve it.
      </p>
    </div>
  )
}
