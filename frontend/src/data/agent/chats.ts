import { z } from "zod"

import { studioFetch } from "../session"

/*
 * The list of a person's chats with the Agent, kept by Studio's backend. It
 * answers only for whoever is signed in; a chat that is someone else's does
 * not exist. What was said in a chat is in the Agent's thread its
 * `threadId` names (use-agent.ts).
 */

const chatRef = z.object({
  id: z.number(),
  /** The Agent's thread that holds what was said; traces carry it too. */
  threadId: z.string(),
})
export type ChatRef = z.infer<typeof chatRef>

const chat = chatRef.extend({
  /** The start of its first question, until the person renames it. */
  title: z.string().nullable(),
  askedAt: z.string(),
  /** An answer in it is still being worked on. */
  working: z.boolean(),
})
export type Chat = z.infer<typeof chat>

const chatList = z.object({
  chats: chat.array(),
  lastOpen: z.number().nullable(),
})

/** What a chat goes by; one asked nothing in words has no title. */
export const chatName = (of: Pick<Chat, "title">) => of.title ?? "New chat"

async function send(path: string, method = "GET", body?: unknown) {
  const response = await studioFetch(`/chats${path}`, {
    method,
    ...(body === undefined
      ? {}
      : {
          body: JSON.stringify(body),
          headers: { "Content-Type": "application/json" },
        }),
  })
  if (!response.ok) throw new Error(`chats answered ${response.status}`)
  return response
}

export const listChats = async () =>
  chatList.parse(await (await send("")).json())

/** A new chat, or the empty one the person already has. */
export const makeChat = async () =>
  chatRef.parse(await (await send("", "POST")).json())

/** Makes a chat the one last open, and ready to go on with. */
export const openChat = async (id: number) =>
  chatRef.parse(await (await send(`/${id}/open`, "POST")).json())

/** Ends the answer being worked on in it, whichever page asked for it. */
export const stopChat = (id: number) => send(`/${id}/stop`, "POST")

export const renameChat = (id: number, title: string) =>
  send(`/${id}`, "PATCH", { title })

export const deleteChat = (id: number) => send(`/${id}`, "DELETE")
