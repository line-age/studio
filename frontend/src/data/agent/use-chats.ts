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
 * place. Every change says whether it worked; when not, nothing changed.
 */
export function useChats(onLeave?: () => void) {
  const [chats, setChats] = useState<readonly Chat[] | null>(null)
  const [current, setCurrent] = useState<string | null>(null)
  const [down, setDown] = useState(false)
  const leave = useRef(onLeave)
  useEffect(() => {
    leave.current = onLeave
  })
  // The last chat asked for wins, however long an earlier one takes to open.
  const wanted = useRef(0)

  const refresh = useCallback(async () => {
    setChats((await listChats()).chats)
  }, [])

  const show = useCallback(async (ready: () => Promise<string>) => {
    const mine = ++wanted.current
    const id = await ready()
    if (mine !== wanted.current) return
    leave.current?.()
    setCurrent(id)
  }, [])

  useEffect(() => {
    const first = async () => {
      const list = await listChats()
      setChats(list.chats)
      const last = list.lastOpen
      if (last === null) return makeChat()
      await openChat(last)
      return last
    }
    void worked(show(first)).then((ok) => setDown(!ok))
    const opening = wanted
    return () => {
      opening.current++
    }
  }, [show])

  return {
    chats,
    /** The open chat's id; null until the first one is ready. */
    current,
    /** The chats could not be read, so none is open. */
    down: down && current === null,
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
      const ok = await worked(deleteChat(id))
      if (!ok) return false
      setChats((list) => list?.filter((chat) => chat.id !== id) ?? null)
      // The open chat is gone: an empty one takes its place, or nothing can.
      if (id === current && !(await worked(show(makeChat)))) {
        setCurrent(null)
        setDown(true)
      }
      return true
    },
  }
}
