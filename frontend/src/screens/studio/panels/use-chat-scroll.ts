import { useCallback, useEffect, useRef, useState, type RefObject } from "react"

const NEAR = 48
const ABOVE = 8

const endOf = (log: HTMLElement) => log.scrollHeight - log.clientHeight

function newest(log: HTMLElement): HTMLElement | undefined {
  return [...log.querySelectorAll<HTMLElement>("[data-turn]:not(:empty)")].at(
    -1
  )
}

function startOf(log: HTMLElement, part: "turn" | "answer"): number {
  const turn = newest(log)
  if (!turn) return endOf(log)
  const answer =
    part === "answer"
      ? turn.querySelector<HTMLElement>('[role="article"]')
      : null
  return Math.max(0, (answer ?? turn).offsetTop - ABOVE)
}

export function useChatScroll({
  asked,
  answered,
  editing,
  progress,
}: {
  asked: string | undefined
  answered: string | undefined
  editing: string | null
  progress: string
}): {
  logRef: RefObject<HTMLDivElement | null>
  onScroll: () => void
  unseen: boolean
  showNewest: () => void
} {
  const logRef = useRef<HTMLDivElement>(null)
  const following = useRef(true)
  const placed = useRef<number | null>(null)
  const atEditing = useRef(false)
  const was = useRef<{
    asked: string | undefined
    answered: string | undefined
    editing: string | null
  }>({ asked, answered, editing: null })
  const [unseen, setUnseen] = useState(false)

  const place = useCallback((log: HTMLElement, top: number) => {
    log.scrollTo({ top })
    placed.current = log.scrollTop
    following.current = true
    setUnseen(false)
  }, [])

  useEffect(() => {
    const log = logRef.current
    if (!log) return
    const before = was.current
    was.current = { asked, answered, editing }
    const end = endOf(log)
    const started = editing !== null && editing !== before.editing
    const loading = before.asked === undefined
    if (started || (editing !== null && loading)) atEditing.current = true
    else if (editing === null || asked !== before.asked)
      atEditing.current = false
    if (started || (atEditing.current && following.current)) {
      place(log, end)
      return
    }
    const target = Math.min(end, startOf(log, "turn"))
    if (asked !== before.asked) place(log, target)
    else if (following.current) place(log, Math.max(log.scrollTop, target))
    else if (
      answered !== before.answered &&
      startOf(log, "answer") > log.scrollTop + log.clientHeight - NEAR
    )
      setUnseen(true)
  }, [asked, answered, editing, progress, place])

  const onScroll = () => {
    const log = logRef.current
    if (!log) return
    const atEnd = endOf(log) - log.scrollTop <= NEAR
    const stayed =
      placed.current !== null && Math.abs(log.scrollTop - placed.current) < 2
    following.current = atEnd || stayed
    if (
      atEnd ||
      startOf(log, "answer") <= log.scrollTop + log.clientHeight - NEAR
    )
      setUnseen(false)
  }

  const showNewest = () => {
    const log = logRef.current
    if (!log) return
    place(log, Math.min(endOf(log), startOf(log, "answer")))
    log.focus({ preventScroll: true })
  }

  return { logRef, onScroll, unseen, showNewest }
}
