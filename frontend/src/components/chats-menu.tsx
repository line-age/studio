import { useEffect, useRef, useState } from "react"

import { emptyWords } from "@/components/empty-words"
import { Icon } from "@/components/icons/icon"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Skeleton } from "@/components/ui/skeleton"
import { WaitingRow } from "@/components/waiting-row"
import { chatName, type Chat, type ChatRef } from "@/data/agent/chats"
import { cn } from "@/lib/utils"

/** The most a name holds, as the backend keeps it. */
const LONGEST_NAME = 120

/** How often an open menu asks again while a chat is being answered. */
const LOOK_AGAIN = 3000

const day = (at: string) =>
  new Date(at).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })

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
 * The person's chats, from the title in the Agent panel's head: the last
 * asked first, the open one marked, with Rename and Delete on each. Both
 * happen in the row itself: a name is typed in its place, and deleting asks
 * there first.
 */
export function ChatsMenu({
  title,
  chats,
  current,
  failed = false,
  onLook,
  ...actions
}: ChatActions & {
  /** The open chat's name. */
  title: string
  /** The chats, last asked first; null while they are read. */
  chats: readonly Chat[] | null
  /** The open chat's id. */
  current: number | null
  /** The chats could not be read. */
  failed?: boolean
  /** Asks for the chats again: when the menu opens, and while one works. */
  onLook: () => void
}) {
  const [open, setOpen] = useState(false)
  const look = useRef(onLook)
  useEffect(() => {
    look.current = onLook
  })
  const working = chats?.some((chat) => chat.working) ?? false
  useEffect(() => {
    if (!open || !working) return
    const timer = setInterval(() => look.current(), LOOK_AGAIN)
    return () => clearInterval(timer)
  }, [open, working])
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) onLook()
      }}
    >
      <PopoverTrigger className="-mx-1 flex max-w-full min-w-0 items-center gap-1 rounded-md px-1 py-0.5 type-body text-strong-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring aria-expanded:bg-muted">
        <span className="truncate">{title}</span>
        <Icon name="chevron-down" className="size-3.25 shrink-0" />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label="Your chats"
        className="max-h-96 w-80 gap-0 overflow-y-auto p-1"
      >
        {failed && (
          <p role="alert" className="p-2 type-label text-muted-foreground">
            Your chats could not be read. Try again.
          </p>
        )}
        {chats === null ? (
          !failed && (
            <div role="status" className="flex flex-col gap-2 p-2">
              <span className="sr-only">Reading your chats</span>
              <Skeleton className="h-3 w-48" />
              <Skeleton className="h-3 w-56" />
            </div>
          )
        ) : chats.length === 0 ? (
          <p className="p-2 type-label text-muted-foreground">
            {emptyWords.nothingYet("chats")} One is listed here once you have
            asked something in it.
          </p>
        ) : (
          <ul className="flex flex-col">
            {chats.map((chat) => (
              <li key={chat.id}>
                <ChatRow
                  chat={chat}
                  current={chat.id === current}
                  {...actions}
                  onOpen={(id) => {
                    setOpen(false)
                    if (id !== current) actions.onOpen(id)
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  )
}

function ChatRow({
  chat,
  current,
  onOpen,
  onRename,
  onDelete,
  waitingIn,
}: ChatActions & { chat: Chat; current: boolean }) {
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
    <div
      className={cn(
        "group flex items-center gap-0.5 rounded-md pr-1 hover:bg-muted",
        current && "bg-selected"
      )}
    >
      <button
        type="button"
        aria-current={current || undefined}
        onClick={() => onOpen(chat.id)}
        className="flex min-w-0 flex-1 flex-col rounded-md px-2 py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="w-full truncate type-body text-foreground">
          {name}
        </span>
        <span className="type-label text-muted-foreground">
          {chat.working ? "Working on an answer" : day(chat.askedAt)}
        </span>
      </button>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={`Rename ${name}`}
        onClick={() => setDoing("rename")}
      >
        <Icon name="pencil" className="size-3.5" />
      </Button>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={`Delete ${name}`}
        onClick={() => setDoing("delete")}
      >
        <Icon name="close" className="size-3.5" />
      </Button>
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
            // Esc leaves the name as it was; the menu stays open.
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
