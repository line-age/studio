import { useEffect, useEffectEvent, useRef, useState } from "react"

import { emptyWords } from "@/components/empty-words"
import { Icon } from "@/components/icons/icon"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { WaitingRow } from "@/components/waiting-row"
import { chatName, type Chat, type ChatRef } from "@/data/agent/chats"

/** The most a name holds, as the backend keeps it. */
const LONGEST_NAME = 120

/** How often the list asks again while a chat is being answered. */
const LOOK_AGAIN = 3000

/** The day a chat was last asked something; the year only when not this one. */
const day = (at: string) => {
  const date = new Date(at)
  const thisYear = date.getFullYear() === new Date().getFullYear()
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    ...(thisYear ? {} : { year: "numeric" }),
  })
}

/** The chats under the day each was last asked, in the order they come. */
function byDay(chats: readonly Chat[]) {
  const days = new Map<string, Chat[]>()
  for (const chat of chats) {
    const on = day(chat.askedAt)
    days.set(on, [...(days.get(on) ?? []), chat])
  }
  return [...days]
}

interface ChatActions {
  /** Opens a chat in place of the one on screen. */
  onOpen: (id: number) => void
  /** Gives a chat a name; false when it could not be saved. */
  onRename: (id: number, name: string) => Promise<boolean>
  /** Deletes a chat; false when it could not be. */
  onDelete: (id: number) => Promise<boolean>
  /** How many cards in a chat still wait for a press; null when not known. */
  waitingIn: (chat: ChatRef) => Promise<number | null>
}

/**
 * The person's chats, in place of the conversation (the owner, 2026-12-27):
 * under the day each was last asked, the newest first. A press opens one;
 * its "..." holds Rename and Delete. Both happen in the row itself: a name is
 * typed in its place, and deleting asks there first.
 */
export function ChatsList({
  chats,
  failed = false,
  onLook,
  ...actions
}: ChatActions & {
  /** The chats, last asked first; null while they are read. */
  chats: readonly Chat[] | null
  /** The chats could not be read. */
  failed?: boolean
  /** Asks for the chats again: as the list comes up, and while one works. */
  onLook: () => void
}) {
  const look = useEffectEvent(onLook)
  const working = chats?.some((chat) => chat.working) ?? false
  useEffect(() => look(), [])
  useEffect(() => {
    if (!working) return
    const timer = setInterval(() => look(), LOOK_AGAIN)
    return () => clearInterval(timer)
  }, [working])
  return (
    <section
      aria-label="Your chats"
      className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-1 pt-2 pb-3"
    >
      {failed && (
        <p role="alert" className="px-2 type-label text-muted-foreground">
          Your chats could not be read. Try again.
        </p>
      )}
      {chats === null ? (
        !failed && (
          <div role="status" className="flex flex-col gap-2 px-2">
            <span className="sr-only">Reading your chats</span>
            <Skeleton className="h-3 w-48" />
            <Skeleton className="h-3 w-56" />
          </div>
        )
      ) : chats.length === 0 ? (
        <p className="px-2 type-label text-muted-foreground">
          {emptyWords.nothingYet("chats")} One is listed here once you have
          asked something in it.
        </p>
      ) : (
        byDay(chats).map(([on, asked]) => (
          <div key={on} className="flex flex-col gap-1">
            <h3 className="px-2 type-label text-muted-foreground">{on}</h3>
            <ul aria-label={on} className="flex flex-col">
              {asked.map((chat) => (
                <li key={chat.id}>
                  <ChatRow chat={chat} {...actions} />
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  )
}

function ChatRow({
  chat,
  onOpen,
  onRename,
  onDelete,
  waitingIn,
}: ChatActions & { chat: Chat }) {
  const [doing, setDoing] = useState<"rename" | "delete" | null>(null)
  const name = chatName(chat)
  if (doing === "rename")
    return (
      <RenameChat
        name={name}
        onSave={(to) => onRename(chat.id, to)}
        onEnd={() => setDoing(null)}
      />
    )
  if (doing === "delete")
    return (
      <DeleteChat
        name={name}
        working={chat.working}
        waitingIn={() => waitingIn(chat)}
        onDelete={() => onDelete(chat.id)}
        onCancel={() => setDoing(null)}
      />
    )
  return (
    <div className="flex items-center gap-0.5 rounded-md pr-1 hover:bg-muted">
      <button
        type="button"
        onClick={() => onOpen(chat.id)}
        className="flex min-w-0 flex-1 flex-col rounded-md px-2 py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="w-full truncate type-body text-strong-foreground">
          {name}
        </span>
        {chat.working && (
          <span className="type-label text-muted-foreground">
            Working on an answer
          </span>
        )}
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={`More for ${name}`}
            />
          }
        >
          <Icon name="more" className="size-3.75 rotate-90" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-40">
          <DropdownMenuItem onClick={() => setDoing("rename")}>
            <Icon name="pencil" />
            Rename
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setDoing("delete")}>
            <Icon name="close" />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

function RenameChat({
  name,
  onSave,
  onEnd,
}: {
  name: string
  onSave: (name: string) => Promise<boolean>
  onEnd: () => void
}) {
  const [words, setWords] = useState(name.slice(0, LONGEST_NAME))
  const [state, setState] = useState<"typing" | "saving" | "failed">("typing")
  const box = useRef<HTMLInputElement>(null)
  useEffect(() => {
    box.current?.focus()
    box.current?.select()
  }, [])
  return (
    <form
      className="flex flex-col gap-1 p-1"
      onSubmit={(event) => {
        event.preventDefault()
        const to = words.trim()
        if (!to || to === name) return onEnd()
        setState("saving")
        void onSave(to).then((ok) => (ok ? onEnd() : setState("failed")))
      }}
    >
      <div className="flex items-center gap-1.5">
        <Input
          ref={box}
          aria-label="Name of the chat"
          value={words}
          maxLength={LONGEST_NAME}
          disabled={state === "saving"}
          onChange={(event) => setWords(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return
            // Esc leaves the name as it was; the list stays.
            event.preventDefault()
            event.stopPropagation()
            onEnd()
          }}
        />
        <Button
          type="submit"
          variant="outline"
          size="sm"
          disabled={state === "saving"}
        >
          Save
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onEnd}>
          Cancel
        </Button>
      </div>
      {state === "failed" && (
        <p role="alert" className="type-label text-destructive">
          The name could not be saved. Try again.
        </p>
      )}
    </form>
  )
}

function DeleteChat({
  name,
  working,
  waitingIn,
  onDelete,
  onCancel,
}: {
  name: string
  working: boolean
  waitingIn: () => Promise<number | null>
  onDelete: () => Promise<boolean>
  onCancel: () => void
}) {
  const [waiting, setWaiting] = useState<number | null>(null)
  const [state, setState] = useState<"waiting" | "saving" | "failed">("waiting")
  const ask = useRef(waitingIn)
  useEffect(() => {
    let here = true
    void ask.current().then((count) => here && setWaiting(count))
    return () => {
      here = false
    }
  }, [])
  const detail = [
    "This cannot be undone. What was proposed or saved from it stays.",
    working && "It is still working on an answer, which stops.",
    waiting === 1 && "1 card in it still waits for you.",
    waiting && waiting > 1 && `${waiting} cards in it still wait for you.`,
  ]
    .filter(Boolean)
    .join(" ")
  return (
    <div className="p-1">
      <WaitingRow
        title={`Delete “${name}”?`}
        detail={detail}
        state={state}
        action="Delete"
        saving="Deleting"
        onAction={() => {
          setState("saving")
          void onDelete().then((ok) => ok || setState("failed"))
        }}
        reason="The chat could not be deleted. Nothing was changed."
        refuse="Cancel"
        onRefuse={onCancel}
      />
    </div>
  )
}
