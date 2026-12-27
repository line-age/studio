import { useEffect, useMemo, useRef, useState } from "react"
import { Client } from "@langchain/langgraph-sdk"
import { z } from "zod"
import { useChannelEffect, useStream } from "@langchain/react"

import type { Question } from "../question"
import { readTags } from "@/data/question-tags"
import { studioFetch } from "../session"
import { redact } from "./secrets"
import {
  agentAnswer,
  agentStep,
  type AgentAnswer,
  type AgentStep,
} from "./answer"

/*
 * The conversation with the Agent service, through this app's own /agent path.
 *
 * Every request goes through studioFetch, as store's do: it says it comes
 * from Studio and a 401 raises "Sign in again". A signed-in person's chats are
 * their own: Studio's backend keeps the list (chats.ts), the service what was
 * said, in the thread the chat names.
 * With nobody signed in (VITE_AUTH=local) there is one shared thread, kept by
 * the service alone: a reload shows it again, and "Clear chat" deletes it.
 */

const SHARED_THREAD_ID = "5d1f0c1e-7a57-4c0d-9e61-a6e17d10a9e7"
const ASSISTANT = "agent"

export interface AgentTurn {
  id: string
  question: Question
  /** The checked answer, or null while it is worked on (or when it was stopped). */
  answer: AgentAnswer | null
  /** The store reads the Agent made for it. */
  tools: string[]
  /** What it did, in plain words, kept on the reply. */
  steps: AgentStep[]
}

const rawMessage = z.object({
  id: z.string().optional(),
  type: z.string().optional(),
  content: z.unknown().optional(),
  additional_kwargs: z.record(z.string(), z.unknown()).optional(),
})
type RawMessage = z.infer<typeof rawMessage>
const serialised = z.object({ lc: z.unknown(), kwargs: rawMessage })

/** A message from the thread's saved state: plain, or a serialised LangChain object. */
export function savedMessage(raw: unknown): RawMessage {
  const wrapped = serialised.safeParse(raw)
  if (wrapped.success) return wrapped.data.kwargs
  const plain = rawMessage.safeParse(raw)
  return plain.success ? plain.data : {}
}

const toolNames = z.array(z.string())
const savedValues = z.object({ messages: z.array(z.unknown()).optional() })
/** What `generate_reply` sends on the custom stream while its loop runs. */
const sentSteps = z.object({ steps: agentStep.array() })

/**
 * The steps in a custom event: the protocol carries what the graph wrote as
 * the event's `payload`; an older server sends it as the data itself.
 */
export function sentStepsOf(data: unknown): AgentStep[] | null {
  for (const candidate of [
    typeof data === "object" && data !== null && "payload" in data
      ? data.payload
      : undefined,
    data,
  ]) {
    const read = sentSteps.safeParse(candidate)
    if (read.success) return read.data.steps
  }
  return null
}
const streamValues = z.object({
  steps: z.unknown().optional(),
  answers: z.string().nullable().optional(),
  answer: z.unknown().optional(),
  cite_job: z.unknown().optional(),
  cite: z
    .object({ findings: z.record(z.string(), z.unknown()).optional() })
    .nullable()
    .optional(),
})

/** The one client for the Agent service, sending through studioFetch. */
const client = new Client({
  apiUrl: `${window.location.origin}/agent`,
  callerOptions: { fetch: studioFetch },
})

/** Turns from the thread's messages: each question, and the answer that names it. */
export function turnsFrom(messages: readonly RawMessage[]): AgentTurn[] {
  const turns: AgentTurn[] = []
  const byId = new Map<string, AgentTurn>()
  for (const message of messages) {
    const extra = message.additional_kwargs ?? {}
    if (message.type === "human" && message.id) {
      if (byId.has(message.id)) continue
      // The question Studio itself sent, kept by the Agent as sent (its schema
      // is agent/contract/question.schema.json).
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- read back as written
      const question = (extra.question as Question | undefined) ?? {
        words: String(message.content ?? ""),
        about: [],
        network: "",
      }
      const tags = readTags(extra.tags, question.words)
      const turn: AgentTurn = {
        id: message.id,
        question: tags.length > 0 ? { ...question, tags } : question,
        answer: null,
        tools: [],
        steps: [],
      }
      turns.push(turn)
      byId.set(message.id, turn)
    } else if (message.type === "ai" && typeof extra.answers === "string") {
      const turn = byId.get(extra.answers)
      const parsed = agentAnswer.safeParse(extra.answer)
      // Only an answer the service checked is ever shown.
      if (turn && parsed.success && parsed.data.checked) {
        turn.answer = parsed.data
        const tools = toolNames.safeParse(extra.tools)
        turn.tools = tools.success ? tools.data : []
        const steps = agentStep.array().safeParse(extra.steps)
        turn.steps = steps.success ? steps.data : []
      }
    }
  }
  return turns
}

/** What was said in a chat, without opening it. */
export async function readChat(threadId: string): Promise<AgentTurn[]> {
  const { values } = await client.threads.getState(threadId)
  return turnsFrom((savedValues.parse(values).messages ?? []).map(savedMessage))
}

/** Makes sure the shared thread exists; it must before the stream opens it. */
export function useSharedThread(epoch: number): "ready" | "down" | "starting" {
  const [state, setState] = useState<"ready" | "down" | "starting">("starting")
  useEffect(() => {
    let live = true
    client.threads
      .create({ threadId: SHARED_THREAD_ID, ifExists: "do_nothing" })
      .then(() => live && setState("ready"))
      .catch(() => live && setState("down"))
    return () => {
      live = false
    }
  }, [epoch])
  return state
}

/**
 * The message a question is sent as. A key or token in the words is replaced first, so
 * it never reaches the service, its saved runs or a trace.
 */
/**
 * The message a question goes in. Where the map is travels beside the question,
 * under its own key: an Agent older than the map view refuses a question with a
 * field it does not know, and reads only `question`, so it answers as before.
 */
export function questionMessage(question: Question, id: string) {
  const words = redact(question.words)
  const map_view = question.view?.map_view
  const { tags, ...rest } = question
  const sent: Question = { ...rest, words }
  if (question.view) {
    sent.view = { ...question.view }
    delete sent.view.map_view
  }
  return {
    type: "human" as const,
    id,
    content: words,
    additional_kwargs: {
      question: sent,
      ...(map_view ? { map_view } : {}),
      ...(tags && words === question.words ? { tags } : {}),
    },
  }
}

/** Ends every run going on in the shared thread, whichever page started it. */
async function stopShared() {
  const runs = await client.runs.list(SHARED_THREAD_ID)
  for (const run of runs) {
    if (run.status === "pending" || run.status === "running")
      await client.runs.cancel(SHARED_THREAD_ID, run.run_id, true)
  }
}

/**
 * The conversation in one chat; the shared one when none is named. `stopRuns`
 * ends whatever the Agent is working on in it, asked of the server: the stream
 * knows only a run started from this page since the chat was opened.
 */
export function useAgent(
  threadId: string = SHARED_THREAD_ID,
  stopRuns: () => Promise<unknown> = stopShared
) {
  // A question is sent after its details are read; by then the person may have
  // opened another chat, and this one's stream takes nothing any more.
  const here = useRef(true)
  useEffect(() => {
    here.current = true
    return () => {
      here.current = false
    }
  }, [])
  // The steps `generate_reply` sends as they change, while its loop runs (the
  // graph's custom stream): which tool runs, the plan. Values arrive only as
  // each node ends, so without these the line would stand still.
  const [sent, setSent] = useState<AgentStep[] | null>(null)
  const stream = useStream({
    client: client,
    // The stream and the questions do not go through the client's own fetch.
    fetch: studioFetch,
    assistantId: ASSISTANT,
    threadId,
  })
  useChannelEffect(stream, ["custom"], {
    onEvent: (event) => {
      if (event.method !== "custom") return
      const steps = sentStepsOf(event.params.data)
      if (steps) setSent(steps)
    },
  })
  // Messages come two ways: `messages`, assembled live from the stream, which
  // has no additional_kwargs for a reply still arriving; and `values.messages`,
  // the thread's saved state, as serialised LangChain objects. The answer
  // travels in additional_kwargs, so the saved copy fills in what the live one
  // lacks.
  const live = stream.messages
  // The stream does not always pass on the state a run ends with, so the
  // thread is read again whenever a run ends (and once on mount).
  const [saved, setSaved] = useState<unknown[]>([])
  const working = stream.isLoading
  useEffect(() => {
    if (working) return
    let current = true
    client.threads
      .getState(threadId)
      .then((state) => {
        const values = savedValues.safeParse(state.values)
        if (current)
          setSaved(values.success ? (values.data.messages ?? []) : [])
      })
      .catch(() => undefined)
    return () => {
      current = false
    }
  }, [working, threadId])
  const turns = useMemo(() => {
    const extras = new Map<string, Record<string, unknown>>()
    const fromSaved = saved.map(savedMessage)
    for (const m of fromSaved) {
      if (m.id && m.additional_kwargs) extras.set(m.id, m.additional_kwargs)
    }
    const fromLive = live.map((m) => ({
      id: m.id,
      type: m.getType(),
      content: m.content,
      additional_kwargs: {
        ...(m.id ? extras.get(m.id) : undefined),
        ...m.additional_kwargs,
      },
    }))
    // Live first, for order; then the saved replies, which carry every answer.
    return turnsFrom([...fromLive, ...fromSaved.filter((m) => m.type === "ai")])
  }, [live, saved])

  /**
   * `onFailed` runs once when the run fails or the service cannot be reached, so the
   * person can send the question again. The SDK may report one failure twice.
   */
  const ask = (question: Question, onFailed?: () => void) => {
    let reported = false
    const failed = () => {
      if (reported) return
      reported = true
      onFailed?.()
    }
    if (!here.current) {
      failed()
      return Promise.resolve()
    }
    // A new run's steps come from its own events, never the last run's.
    setSent(null)
    return (
      stream
        .submit(
          // The SDK types a run's input by the graph's state, which this app does
          // not import; the Agent reads only `messages`.
          // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- see above
          {
            messages: [questionMessage(question, crypto.randomUUID())],
          } as never,
          { multitaskStrategy: "reject", onError: failed }
        )
        // "reject" throws when a run is already in flight.
        .catch(failed)
    )
  }

  // A run stopped mid-graph leaves the thread waiting on its next step, which
  // the stream reads as still running, even after a reload. Ending the graph
  // as a node nothing follows (no search left either) makes it idle again.
  // Rejects when the Agent could not be told: the answer is then still going on.
  const stop = async () => {
    await stopRuns()
    await stream.stop({ cancel: true })
    await client.threads
      .updateState(threadId, {
        values: { cite_job: null },
        asNode: "generate_reply",
      })
      .catch(() => undefined)
  }

  const clear = async () => {
    if (stream.isLoading) await stop().catch(() => undefined)
    await client.threads.delete(threadId).catch(() => undefined)
    await client.threads.create({
      threadId,
      ifExists: "do_nothing",
    })
  }

  // What the Agent is doing now: the graph keeps it in its state ("steps"),
  // which arrives on the values stream as each node finishes.
  // Until the new run's first node clears it, the state still holds the last
  // answer (and its finished steps): only a cleared state is this run's.
  // While cite searches, the answer so far is already in the state: its steps
  // are this run's too, and its answer is shown before the run ends.
  const read = streamValues.safeParse(stream.values)
  const values = read.success ? read.data : undefined
  const searching = working && values?.cite_job != null
  const nowDoing = agentStep
    .array()
    .safeParse(values?.answers == null || searching ? values?.steps : [])
  const sofar = agentAnswer.safeParse(values?.answer)
  const shown =
    searching && sofar.success && sofar.data.checked
      ? turns.map((t) =>
          t.id === values?.answers && !t.answer
            ? { ...t, answer: sofar.data }
            : t
        )
      : turns

  return {
    turns: shown,
    searching,
    /** What cite found that the thread keeps, even after Start fresh. */
    carried: Object.keys(values?.cite?.findings ?? {}).length,
    liveSteps: !working
      ? []
      : !searching && sent
        ? sent
        : nowDoing.success
          ? nowDoing.data
          : [],
    ask,
    stop,
    clear,
    working: stream.isLoading,
    /** The thread's saved messages are still being read. */
    reading: stream.isThreadLoading,
    error: stream.error ? String(stream.error) : null,
  }
}
