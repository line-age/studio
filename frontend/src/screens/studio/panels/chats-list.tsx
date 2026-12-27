import { useEffect, useEffectEvent, useId, useRef, useState } from "react"

import { EmptyState } from "@/components/empty-state"
import { IconButton } from "@/components/icon-button"
import { Icon } from "@/components/icons/icon"
import { SkeletonList } from "@/components/skeleton-list"
import { Button } from "@/components/ui/button"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { WaitingRow } from "@/components/waiting-row"
import { chatName, type Chat, type ChatRef } from "@/data/agent/chats"

import { openFromKeyboard } from "../add-to-agent"
import { DayHeading } from "../details/day-heading"
import { RowGlide } from "../details/row-glide"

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
 * its menu, behind the dots or a right click as in the left list, holds Rename
 * and Delete. Both happen in the row itself: a name is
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
      className="flex min-h-0 flex-1 flex-col overflow-y-auto px-1.25 pb-3"
    >
      {failed && (
        <p
          role="alert"
          className="px-1.75 py-2 type-label text-muted-foreground"
        >
          Your chats could not be read. Try again.
        </p>
      )}
      {chats === null ? (
        !failed && (
          <div role="status" className="pt-2">
            <span className="sr-only">Reading your chats</span>
            <SkeletonList rows={4} />
          </div>
        )
      ) : chats.length === 0 ? (
        <EmptyState
          kind="nothing-yet"
          things="chats"
          className="px-1.75 pt-2 type-label"
        >
          One is listed here once you have asked something in it.
        </EmptyState>
      ) : (
        byDay(chats).map(([on, asked]) => (
          <div key={on}>
            <div className="px-1.75">
              <DayHeading day={on} />
            </div>
            <ul aria-label={on} className="flex flex-col gap-px">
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
  return (
    <RowGlide view={doing ?? "read"}>
      {doing === "rename" ? (
        <RenameChat
          name={name}
          onSave={(to) => onRename(chat.id, to)}
          onEnd={() => setDoing(null)}
        />
      ) : doing === "delete" ? (
        <DeleteChat
          name={name}
          working={chat.working}
          waitingIn={() => waitingIn(chat)}
          onDelete={() => onDelete(chat.id)}
          onCancel={() => setDoing(null)}
        />
      ) : (
        <ReadRow
          name={name}
          working={chat.working}
          onOpen={() => onOpen(chat.id)}
          onDo={setDoing}
        />
      )}
    </RowGlide>
  )
}

/** A chat as the left list draws a pipeline: its actions come on pointing or focus. */
function ReadRow({
  name,
  working,
  onOpen,
  onDo,
}: {
  name: string
  working: boolean
  onOpen: () => void
  onDo: (what: "rename" | "delete") => void
}) {
  const items = [
    { label: "Rename", icon: "pencil", variant: "default", does: "rename" },
    { label: "Delete", icon: "close", variant: "destructive", does: "delete" },
  ] as const
  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={
          <div className="group/row flex h-7 items-center gap-1.5 rounded-lg pr-1.75 transition-colors hover:bg-band has-aria-expanded:bg-band" />
        }
      >
        <button
          type="button"
          onClick={onOpen}
          onKeyDown={openFromKeyboard}
          className="flex h-full min-w-0 flex-1 items-center rounded-lg pl-1.75 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
          <span className="truncate type-label text-foreground">{name}</span>
          {working && <span className="sr-only">, working on an answer</span>}
        </button>
        {working && (
          <span
            aria-hidden="true"
            className="shrink-0 type-meta text-muted-foreground"
          >
            Working on an answer
          </span>
        )}
        <span className="hidden shrink-0 items-center group-focus-within/row:flex group-hover/row:flex group-has-aria-expanded/row:flex">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <IconButton label={`More for ${name}`} className="size-6" />
              }
            >
              <Icon name="more" className="size-3.75" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-40">
              {items.map(({ label, icon, variant, does }) => (
                <DropdownMenuItem
                  key={does}
                  variant={variant}
                  onClick={() => onDo(does)}
                >
                  <Icon name={icon} />
                  {label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </span>
      </ContextMenuTrigger>
      <ContextMenuContent className="min-w-40" aria-label={name}>
        {items.map(({ label, icon, variant, does }) => (
          <ContextMenuItem
            key={does}
            variant={variant}
            onClick={() => onDo(does)}
          >
            <Icon name={icon} />
            {label}
          </ContextMenuItem>
        ))}
      </ContextMenuContent>
    </ContextMenu>
  )
}

/** The name in its field, with Save and Cancel under it, as a fact is edited in Details. */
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
  const why = useId()
  useEffect(() => {
    box.current?.focus()
    box.current?.select()
  }, [])
  return (
    <form
      className="flex flex-col gap-1.5 py-0.5"
      onSubmit={(event) => {
        event.preventDefault()
        const to = words.trim()
        if (!to || to === name) return onEnd()
        setState("saving")
        void onSave(to).then((ok) => (ok ? onEnd() : setState("failed")))
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || state === "saving") return
        // Esc leaves the name as it was; the list stays.
        event.preventDefault()
        event.stopPropagation()
        onEnd()
      }}
    >
      <Input
        ref={box}
        aria-label="Name of the chat"
        aria-invalid={state === "failed" || undefined}
        aria-describedby={state === "failed" ? why : undefined}
        value={words}
        maxLength={LONGEST_NAME}
        disabled={state === "saving"}
        onChange={(event) => setWords(event.target.value)}
        className="px-1.5"
      />
      {state === "failed" && (
        <p
          id={why}
          role="alert"
          className="animate-in px-1.75 type-micro text-destructive duration-150 fade-in-0"
        >
          Couldn't save. Nothing was changed. Try again.
        </p>
      )}
      <div className="flex animate-in items-center gap-1.5 pb-1 duration-150 ease-out fade-in-0 slide-in-from-top-1 motion-reduce:slide-in-from-top-0">
        <Button
          type="submit"
          size="xs"
          disabled={state === "saving" || !words.trim()}
        >
          {state === "saving" ? "Saving" : "Save"}
        </Button>
        <Button
          type="button"
          size="xs"
          variant="outline"
          disabled={state === "saving"}
          onClick={onEnd}
        >
          Cancel
        </Button>
      </div>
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
    <div className="py-0.5">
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
        reason="Couldn't delete the chat. Nothing was changed."
        refuse="Cancel"
        onRefuse={onCancel}
      />
    </div>
  )
}
