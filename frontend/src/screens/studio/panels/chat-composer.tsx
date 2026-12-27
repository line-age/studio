import type { ComponentProps } from "react"

import { Composer } from "@/components/composer"
import type { AgentStatement } from "@/data/agent/answer"
import type { Mentioned } from "@/data/question"

import { useMentions } from "./use-mentions"

export function ChatComposer({
  lastAnswer,
  ...composer
}: Omit<ComponentProps<typeof Composer<Mentioned>>, "mentions"> & {
  lastAnswer?: readonly AgentStatement[]
}) {
  return <Composer {...composer} mentions={useMentions(lastAnswer)} />
}
