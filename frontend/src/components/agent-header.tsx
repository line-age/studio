import { Icon } from "@/components/icons/icon"
import { Button } from "@/components/ui/button"

/**
 * The Agent panel's head (Figma AgentHeader, `8:787`): Chats, the chat's
 * title, a new chat and collapse. The chat list is not built yet, so Chats
 * names where it will be and does not open anything.
 */
export function AgentHeader({
  title,
  onNewChat,
  onCollapse,
}: {
  /** The chat's title: its first question, or "New chat". */
  title: string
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
      <h2 className="min-w-0 flex-1 truncate type-body text-strong-foreground">
        {title}
      </h2>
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
