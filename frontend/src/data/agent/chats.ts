import { z } from "zod"

import { studioFetch } from "../session"
import { savedMessage, turnsFrom, type AgentTurn } from "./use-agent"

/*
 * A person's chats with the Agent, kept by Studio's backend. It answers only
 * for whoever is signed in; a chat that is someone else's does not exist.
 */

const chat = z.object({
  id: z.string(),
  /** The name the person gave it; null until they do. */
  title: z.string().nullable(),
  /** The start of its first question, which names it until then. */
  firstWords: z.string().nullable(),
  askedAt: z.string(),
  /** An answer in it is still being worked on. */
  working: z.boolean(),
})
export type Chat = z.infer<typeof chat>

const chatList = z.object({
  chats: chat.array(),
  lastOpen: z.string().nullable(),
})
const newChat = z.object({ id: z.string() })
const savedChat = z.object({ messages: z.unknown().array() })

/** What a chat that was not renamed, or not asked in yet, is called. */
export const chatName = (of: Pick<Chat, "title" | "firstWords">) =>
  of.title ?? (of.firstWords || "New chat")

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

/** A new chat's id, or the id of the empty one the person already has. */
export const makeChat = async () =>
  newChat.parse(await (await send("", "POST")).json()).id

/** Makes a chat ready to go on with; the Agent has all of it after this. */
export const openChat = (id: string) => send(`/${id}/open`, "POST")

export const renameChat = (id: string, title: string) =>
  send(`/${id}`, "PATCH", { title })

export const deleteChat = (id: string) => send(`/${id}`, "DELETE")

/** What was said in a chat, without opening it. */
export async function readChat(id: string): Promise<AgentTurn[]> {
  const { messages } = savedChat.parse(await (await send(`/${id}`)).json())
  return turnsFrom(messages.map(savedMessage))
}
