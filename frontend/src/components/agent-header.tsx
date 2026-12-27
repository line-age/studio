import { Icon } from "@/components/icons/icon"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"

/**
 * The Agent panel's head (Figma AgentHeader, `8:787`): Chats, the chat's
 * title, a new chat and collapse. With `onChats`, Chats goes back to the
 * person's chats (ChatsList), whose own head has no title. Without, there is
 * one chat.
 */
export function AgentHeader({
  title,
  onChats,
  onNewChat,
  onCollapse,
}: {
  /** The chat's title: its first question, or "New chat"; null while it is read; none over the list of chats. */
  title?: string | null
  /** Goes back to the list of chats. */
  onChats?: () => void
  /** Starts a new chat; without it the button is not shown. */
  onNewChat?: () => void
  /** Closes the Agent panel. */
  onCollapse?: () => void
}) {
  return (
    <div className="flex h-bar shrink-0 items-center gap-1.75 pr-1.5 pl-3">
      {title === undefined ? (
        <h2 className="min-w-0 flex-1 type-body text-strong-foreground">
          Chats
        </h2>
      ) : (
        <>
          {onChats ? (
            <button
              type="button"
              onClick={onChats}
              className="-mx-1 shrink-0 rounded-md px-1 py-0.5 type-body text-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            >
              Chats
            </button>
          ) : (
            <span className="shrink-0 type-body text-foreground">Chats</span>
          )}
          <Icon
            name="chevron-right"
            className="size-3.25 shrink-0 text-foreground"
          />
          {title === null ? (
            <span aria-hidden="true" className="flex min-w-0 flex-1">
              <Skeleton className="h-3 w-36 max-w-full" />
            </span>
          ) : (
            <h2 className="min-w-0 flex-1 truncate type-body text-strong-foreground">
              {title}
            </h2>
          )}
        </>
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
