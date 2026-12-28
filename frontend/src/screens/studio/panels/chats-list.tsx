import { useEffect, useEffectEvent, useId, useRef, useState } from "react"
import { AlertDialog } from "@base-ui/react/alert-dialog"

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
import { DialogContent, DialogHeader } from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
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
 * and Delete. A name is typed in the row's place; deleting cannot be undone, so
 * it asks in a small window first.
 */
export function ChatsList({
  chats,
  failed = false,
  onLook,
  onDelete,
  waitingIn,
  ...actions
}: ChatActions & {
  /** The chats, last asked first; null while they are read. */
  chats: readonly Chat[] | null
  /** The chats could not be read. */
  failed?: boolean
  /** Asks for the chats again: as the list comes up, and while one works. */
  onLook: () => void
}) {
  const [asking, setAsking] = useState<Chat | null>(null)
  const list = useRef<HTMLElement>(null)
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
      ref={list}
      tabIndex={-1}
      aria-label="Your chats"
      className="flex min-h-0 flex-1 flex-col overflow-y-auto px-1.25 pb-3 outline-none"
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
                <li key={chat.id} data-chat={chat.id}>
                  <ChatRow
                    chat={chat}
                    onAskDelete={() => setAsking(chat)}
                    {...actions}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
      {asking && (
        <DeleteChat
          key={asking.id}
          name={chatName(asking)}
          working={
            chats?.find((chat) => chat.id === asking.id)?.working ?? false
          }
          waitingIn={() => waitingIn(asking)}
          onDelete={() => onDelete(asking.id)}
          // Back to the chat's row; to the list when the chat is gone.
          returnTo={() =>
            list.current?.querySelector<HTMLElement>(
              `[data-chat="${asking.id}"] button`
            ) ?? list.current
          }
          onClosed={() => setAsking(null)}
        />
      )}
    </section>
  )
}

function ChatRow({
  chat,
  onOpen,
  onRename,
  onAskDelete,
}: Pick<ChatActions, "onOpen" | "onRename"> & {
  chat: Chat
  onAskDelete: () => void
}) {
  const [renaming, setRenaming] = useState(false)
  const name = chatName(chat)
  return (
    <RowGlide view={renaming ? "rename" : "read"}>
      {renaming ? (
        <RenameChat
          name={name}
          onSave={(to) => onRename(chat.id, to)}
          onEnd={() => setRenaming(false)}
        />
      ) : (
        <ReadRow
          name={name}
          working={chat.working}
          onOpen={() => onOpen(chat.id)}
          onDo={(what) =>
            what === "rename" ? setRenaming(true) : onAskDelete()
          }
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

/**
 * Asks before a chat is deleted for good (the owner, 2026-12-27). Cancel has the
 * focus, and a press outside does nothing. It stays until the chat is gone, or
 * says that it is not.
 */
function DeleteChat({
  name,
  working,
  waitingIn,
  onDelete,
  returnTo,
  onClosed,
}: {
  name: string
  working: boolean
  waitingIn: () => Promise<number | null>
  onDelete: () => Promise<boolean>
  returnTo: () => HTMLElement | null
  onClosed: () => void
}) {
  const [open, setOpen] = useState(true)
  const [waiting, setWaiting] = useState<number | null>(null)
  const [state, setState] = useState<"asking" | "deleting" | "failed">("asking")
  const cancel = useRef<HTMLButtonElement>(null)
  const ask = useRef(waitingIn)
  useEffect(() => {
    let here = true
    void ask.current().then((count) => here && setWaiting(count))
    return () => {
      here = false
    }
  }, [])
  const deleting = state === "deleting"
  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(to) => !deleting && setOpen(to)}
      onOpenChangeComplete={(to) => to || onClosed()}
    >
      <DialogContent
        showCloseButton={false}
        initialFocus={cancel}
        finalFocus={returnTo}
        className="sm:max-w-85"
      >
        <DialogHeader className="gap-1.5">
          <AlertDialog.Title className="type-title wrap-anywhere">
            Delete “{name}”?
          </AlertDialog.Title>
          <AlertDialog.Description className="type-label text-muted-foreground">
            This can't be undone. Anything you saved or proposed from it stays.
          </AlertDialog.Description>
          {working && (
            <p className="type-label">
              It is still working on an answer, which will stop.
            </p>
          )}
          {!!waiting && (
            <p className="type-label">
              {waiting === 1
                ? "1 card in it still waits for you."
                : `${waiting} cards in it still wait for you.`}
            </p>
          )}
          {state === "failed" && (
            <p role="alert" className="type-label text-destructive">
              Couldn't delete the chat. Nothing was changed.
            </p>
          )}
        </DialogHeader>
        <div className="flex justify-end gap-2">
          <Button
            ref={cancel}
            size="sm"
            variant="outline"
            disabled={deleting}
            onClick={() => setOpen(false)}
          >
            Cancel
          </Button>
          <Button
            size="sm"
            variant="destructive"
            disabled={deleting}
            onClick={() => {
              setState("deleting")
              void onDelete().then((ok) =>
                ok ? setOpen(false) : setState("failed")
              )
            }}
          >
            {deleting
              ? "Deleting"
              : state === "failed"
                ? "Try again"
                : "Delete"}
          </Button>
        </div>
      </DialogContent>
    </AlertDialog.Root>
  )
}
