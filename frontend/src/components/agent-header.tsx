import type { ReactNode } from "react"

import { Icon } from "@/components/icons/icon"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"

/**
 * The Agent panel's head (Figma AgentHeader, `8:787`): Chats, the chat's
 * title, a new chat and collapse. With `menu` the title opens the person's
 * chats (ChatsMenu); without, there is one chat and the title only names it.
 */
export function AgentHeader({
  title,
  menu,
  onNewChat,
  onCollapse,
}: {
  /** The chat's title: its first question, or "New chat"; null while it is read. */
  title: string | null
  /** The title as a button that opens the chats. */
  menu?: ReactNode
  /** Starts a new chat; without it the button is not shown. */
  onNewChat?: () => void
  /** Closes the Agent panel. */
  onCollapse?: () => void
}) {
  return (
    <div className="flex h-bar shrink-0 items-center gap-1.75 pr-1.5 pl-3">
      <span className="shrink-0 type-body text-foreground">Chats</span>
      <Icon
        name="chevron-right"
        className="size-3.25 shrink-0 text-foreground"
      />
      {title === null ? (
        <span aria-hidden="true" className="flex min-w-0 flex-1">
          <Skeleton className="h-3 w-36 max-w-full" />
        </span>
      ) : menu ? (
        <h2 className="flex min-w-0 flex-1">{menu}</h2>
      ) : (
        <h2 className="min-w-0 flex-1 truncate type-body text-strong-foreground">
          {title}
        </h2>
      )}
      {onNewChat && (
        <Button
          variant="ghost"
          size="icon"
          aria-label="New chat"
          onClick={onNewChat}
        >
          <Icon name="plus" />
        </Button>
      )}
      {onCollapse && (
        <Button
          variant="ghost"
          size="icon"
          aria-label="Close the Agent"
          onClick={onCollapse}
        >
          <Icon name="collapse-left" />
        </Button>
      )}
    </div>
  )
}
