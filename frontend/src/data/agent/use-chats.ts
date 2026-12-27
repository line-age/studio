import { useCallback, useEffect, useRef, useState } from "react"

import {
  deleteChat,
  listChats,
  makeChat,
  openChat,
  renameChat,
  type Chat,
} from "./chats"

/** Whether something worked: the backend may not answer, or say no. */
async function worked(doing: Promise<unknown>): Promise<boolean> {
  try {
    await doing
    return true
  } catch {
    return false
  }
}

/**
 * The person's chats and the one that is open: at first the one last open, or
 * a new one. `onLeave` runs just before another chat takes the open one's
 * place, told whether it is the first to open. Every change says whether it worked; when not, nothing changed.
 */
export function useChats(onLeave?: (first: boolean) => void) {
  const [chats, setChats] = useState<readonly Chat[] | null>(null)
  const [current, setCurrent] = useState<string | null>(null)
  const [down, setDown] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)
  // The open chat as it is now, for what comes back after a wait.
  const showing = useRef<string | null>(null)
  const leave = useRef(onLeave)
  useEffect(() => {
    leave.current = onLeave
  })
  // The last chat asked for wins, however long an earlier one takes to open.
  const wanted = useRef(0)

  // So does the last list asked for; a change made since is newer than either.
  const listed = useRef(0)

  const refresh = useCallback(async () => {
    const mine = ++listed.current
    const list = await listChats()
    if (mine === listed.current) setChats(list.chats)
    return list
  }, [])

  const show = useCallback(async (ready: () => Promise<string>) => {
    const mine = ++wanted.current
    const id = await ready()
    if (mine !== wanted.current) return
    leave.current?.(showing.current === null)
    showing.current = id
    setCurrent(id)
  }, [])

  useEffect(() => {
    const first = async () => {
      const { lastOpen: last } = await refresh()
      if (last === null) return makeChat()
      await openChat(last)
      return last
    }
    void worked(show(first)).then((ok) => setDown(!ok))
    const opening = wanted
    return () => {
      opening.current++
    }
  }, [show, refresh])

  return {
    chats,
    /** The open chat's id; null until the first one is ready. */
    current,
    /** The chats could not be read, so none is open. */
    down: down && current === null,
    /** The chat being deleted: nothing more is sent into it. */
    deleting,
    refresh: () => worked(refresh()),
    open: (id: string) =>
      worked(
        show(async () => {
          await openChat(id)
          return id
        })
      ),
    start: () => worked(show(makeChat)),
    rename: async (id: string, title: string) => {
      const ok = await worked(renameChat(id, title))
      if (ok) await worked(refresh())
      return ok
    },
    remove: async (id: string) => {
      setDeleting(id)
      const ok = await worked(deleteChat(id))
      if (!ok) {
        setDeleting(null)
        return false
      }
      listed.current++
      setChats((list) => list?.filter((chat) => chat.id !== id) ?? null)
      // The open chat is gone: an empty one takes its place, or nothing can.
      if (id === showing.current && !(await worked(show(makeChat)))) {
        showing.current = null
        setCurrent(null)
        setDown(true)
      }
      setDeleting(null)
      return true
    },
  }
}
