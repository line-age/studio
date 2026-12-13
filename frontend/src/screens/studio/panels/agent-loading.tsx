import { use } from "react"

import { AgentHeader } from "@/components/agent-header"
import { Composer } from "@/components/composer"
import { SkeletonThread } from "@/components/skeleton-thread"
import { Kbd } from "@/components/ui/kbd"

import { RegionsContext } from "../left-panel-context"
import { AGENT_PLACEHOLDER } from "./agent-placeholder"

/**
 * The Agent while the screen loads: its head with the title pulsing, the
 * thread's lines pulsing and the message box where it will be, off. Laid
 * out as the Agent panel is, so nothing moves when it opens.
 */
export function AgentLoading() {
  const regions = use(RegionsContext)
  return (
    <>
      <AgentHeader
        title={null}
        onCollapse={regions ? () => regions.toggle("agent") : undefined}
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-3 pt-2 pb-3">
        <SkeletonThread />
      </div>
      <div className="flex shrink-0 flex-col gap-2 px-3 pb-3">
        <div className="flex flex-col gap-1.5">
          <Composer
            placeholder={AGENT_PLACEHOLDER}
            disabled
            // The loaded box always has a row for attachments, empty or not.
            attachments={<></>}
          />
          {/* Room for the line under an empty chat's box, "Tab to use this
              example", so the box does not move up when it comes. */}
          <p aria-hidden="true" className="invisible flex px-1 type-label">
            <Kbd>Tab</Kbd>
          </p>
        </div>
      </div>
    </>
  )
}
