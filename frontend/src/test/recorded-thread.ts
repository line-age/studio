/*
 * A recorded thread, served to the real useAgent through a fake LangGraph
 * transport: `useStream` from @langchain/react and the SDK's `Client`. A test
 * mocks both modules with these fakes and sets `recorded` before it renders;
 * everything from useAgent up (turns, steps, the drawn answer) is the app's own.
 *
 *   vi.mock("@langchain/react", async () => (await import("@/test/recorded-thread")).fakeReact)
 *   vi.mock("@langchain/langgraph-sdk", async () => (await import("@/test/recorded-thread")).fakeSdk)
 *
 * The messages are the thread's saved state as the Agent writes it: the
 * question as a human message carrying Studio's question, the reply as an ai
 * message carrying the answer, the tools and the steps. Invented data only.
 */

interface RecordedMessage {
  id: string
  type: "human" | "ai"
  content: string
  additional_kwargs: Record<string, unknown>
}

export const recorded: {
  messages: RecordedMessage[]
  /** The rest of the thread's values: steps, answers, answer, cite_job. */
  values: Record<string, unknown>
  working: boolean
  /** What the app sent, in order. */
  submitted: unknown[]
  stopped: number
} = { messages: [], values: {}, working: false, submitted: [], stopped: 0 }

export function resetRecorded() {
  recorded.messages = []
  recorded.values = {}
  recorded.working = false
  recorded.submitted = []
  recorded.stopped = 0
}

/** One question and the Agent's reply, as the thread keeps them. */
export function exchange(
  n: number,
  question: { words: string; about?: unknown[]; network?: string },
  answer: unknown,
  extra: { tools?: string[]; steps?: unknown[] } = {}
): RecordedMessage[] {
  const id = `q-${n}`
  return [
    {
      id,
      type: "human",
      content: question.words,
      additional_kwargs: {
        question: { about: [], network: "gas", ...question },
      },
    },
    {
      id: `a-${n}`,
      type: "ai",
      content: "",
      additional_kwargs: {
        answers: id,
        answer,
        tools: extra.tools ?? [],
        steps: extra.steps ?? [],
      },
    },
  ]
}

function live(m: RecordedMessage) {
  return { ...m, getType: () => m.type }
}

export const fakeReact = {
  // A recorded thread has no run going on: no custom events arrive.
  useChannelEffect: () => undefined,
  useStream: () => ({
    messages: recorded.messages.map(live),
    values: { messages: recorded.messages, ...recorded.values },
    isLoading: recorded.working,
    isThreadLoading: false,
    error: null,
    submit: (input: unknown) => {
      recorded.submitted.push(input)
      return Promise.resolve()
    },
    stop: () => {
      recorded.stopped += 1
      return Promise.resolve()
    },
  }),
}

class FakeClient {
  threads = {
    create: () => Promise.resolve({}),
    getState: () =>
      Promise.resolve({
        values: { messages: recorded.messages, ...recorded.values },
      }),
    updateState: () => Promise.resolve({}),
    delete: () => Promise.resolve(),
  }
  runs = { list: () => Promise.resolve([]) }
}

export const fakeSdk = { Client: FakeClient }
