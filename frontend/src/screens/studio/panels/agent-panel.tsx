import { Suspense, lazy, use, useEffect, useRef, useState } from "react"

import { AgentHeader } from "@/components/agent-header"
import { SkeletonThread } from "@/components/skeleton-thread"
import { Attachment } from "@/components/attachment"
import { TaggedWords } from "@/components/tagged-words"
import { DoneLine } from "@/components/done-line"
import { Icon } from "@/components/icons/icon"
import { Note } from "@/components/note"
import { YourMessage } from "@/components/your-message"

import { EmptyChat } from "./empty-chat"
import { ProposalLink } from "@/components/proposal-link"
import { Button } from "@/components/ui/button"
import {
  geometryBounds,
  plural,
  sectionLabel,
  unionBounds,
} from "@/data/derive"
import {
  buildQuestion,
  refKey,
  refWords,
  type AgentRef,
  type Looking,
  type Mentioned,
} from "@/data/question"
import type { ThreadItem } from "@/data/schema"

import type { DetailLookup } from "@/data/detail"
import { ensureDetails, useDetailLookup } from "@/data/detail-store"
import { dataSource } from "@/data/load-network"

import { asSent, type Tag } from "@/lib/tagged-text"

import { useSelectionAttachments } from "../add-to-agent"
import { RegionsContext } from "../left-panel-context"
import type { Agent } from "./agent-conversation"
import { loadAgentConversation } from "./agent-conversation-code"
import { StudioWaitingRows } from "./studio-waiting-rows"
import { AgentInbox } from "./agent-inbox"
import { INBOX_SHOWN } from "./inbox-shown"
import { AGENT_PLACEHOLDER } from "./agent-placeholder"
import { ChatComposer } from "./chat-composer"
import { AgentContextCard } from "./agent-context-card"
import { SentReferences } from "./agent-references"
import { SendWhenFree } from "./send-when-free"
import { useRevealSection, useStudioData } from "../studio-data"
import { lookingOf } from "../looking"
import { mapViewNow } from "../use-map-view"
import {
  attachedToQuestion,
  useStudio,
  type QuestionBeingWritten,
  type SentQuestion,
} from "../studio-store"

/*
 * The conversation with the Agent service, on store's data only, with the
 * service's client: a large chunk the sample never needs, fetched beside the
 * first read (`firstOpen`) and drawn as pulsing lines until it is here.
 */
const AgentConversation = lazy(() =>
  loadAgentConversation().then((m) => ({ default: m.AgentConversation }))
)

/** A message sent while the Agent answers, with what was attached to it. */
interface Waiting {
  message: string
  tags: readonly Tag<Mentioned>[]
  written: QuestionBeingWritten
  /** What the screen showed, and where the map was, when Send was pressed. */
  view: Looking
}

const writtenNow = ({
  agentAttachments,
  agentSelection,
  agentRefs,
  agentDraft,
  agentDraftTags,
  mapViewOff,
  filtersLeftOut,
}: QuestionBeingWritten): QuestionBeingWritten => ({
  agentAttachments,
  agentSelection,
  agentRefs,
  agentDraft,
  agentDraftTags,
  mapViewOff,
  filtersLeftOut,
})

/*
 * The Agent panel: the conversation the fixture holds, then the questions
 * asked in this visit. A question is built as the answering service will
 * receive it (src/data/question.ts), but nothing is sent anywhere: there is
 * no Agent behind it yet, and the thread says so after each question.
 */

const ICON: Record<AgentRef["kind"], "line" | "source" | "ask"> = {
  claim: "line",
  citation: "source",
  proposal: "ask",
}

/** Opens the thing a reference names: its section and claim, or its pipeline. */
function useOpenRef(): (ref: AgentRef) => void {
  const { network } = useStudioData()
  const selectAttribute = useStudio((s) => s.selectAttribute)
  const selectPipeline = useStudio((s) => s.selectPipeline)
  const showPipelines = useStudio((s) => s.showPipelines)
  const reveal = useRevealSection()
  const requestFit = useStudio((s) => s.requestFit)
  return (ref) => {
    if (ref.kind === "claim" && ref.owner === "pipeline") {
      const members = network.sections.filter(
        (s) => s.pipelineId === ref.ownerId
      )
      const selected = selectPipeline(
        ref.ownerId,
        members.map((s) => s.id)
      )
      if (!selected) return
      showPipelines()
      requestFit(unionBounds(members.map((s) => geometryBounds(s.geometry))))
      return
    }
    const sectionId = ref.kind === "claim" ? ref.ownerId : ref.sectionId
    const section = network.sections.find((s) => s.id === sectionId)
    if (!section) return
    if (!selectAttribute(section.id, ref.attribute)) return
    reveal(section.id)
    requestFit(geometryBounds(section.geometry))
  }
}

/** A reference in an answer: what it rests on. A click opens it. */
function Reference({ value }: { value: AgentRef }) {
  const { network } = useStudioData()
  const open = useOpenRef()
  const details = useDetailLookup()
  const { title, meta } = refWords(value, network, details)
  return (
    <button
      type="button"
      aria-label={`Open ${title}, ${meta}`}
      onClick={() => open(value)}
      className="self-start rounded-xl text-left transition-colors duration-100 outline-none focus-visible:ring-2 focus-visible:ring-ring hover:[&>div]:bg-muted"
    >
      <Attachment icon={ICON[value.kind]} title={title} meta={meta} />
    </button>
  )
}

/** A question asked in this visit, then the plain fact that nobody answers. */
function Sent({ sent }: { sent: SentQuestion }) {
  const { network } = useStudioData()
  return (
    <>
      <div className="flex flex-col items-end gap-1.5">
        <SentReferences items={sent.attachments} refs={sent.refs} />
        <YourMessage>
          <TaggedWords
            words={sent.question.words}
            tags={sent.question.tags ?? []}
          />
        </YourMessage>
      </div>
      <DoneLine sentence="The Agent cannot answer yet. The question stays here; it was not sent anywhere." />
      {sent.question.about.length > 0 && (
        <span className="sr-only">
          {`Asked about ${plural(sent.question.about.length, "thing")} in ${network.name}.`}
        </span>
      )}
    </>
  )
}

function ThreadEntry({ item }: { item: ThreadItem }) {
  const { network, sectionById } = useStudioData()
  const selectAttribute = useStudio((s) => s.selectAttribute)

  if (item.kind === "marker") {
    return <DoneLine sentence={item.text} />
  }

  if (item.kind === "user") {
    const section = item.attachment
      ? sectionById.get(item.attachment.sectionId)
      : undefined
    return (
      <div className="flex flex-col items-end gap-1.5">
        {section && (
          <Attachment
            title={sectionLabel(section)}
            meta={[
              section.name === null ? null : section.code,
              item.attachment?.attribute,
            ]
              .filter(Boolean)
              .join(" · ")}
          />
        )}
        <YourMessage>{item.text}</YourMessage>
      </div>
    )
  }

  // An answer from store: each statement, then what it rests on.
  if (item.statements.length > 0) {
    return (
      <div className="flex flex-col gap-2.5">
        <p className="type-ui-sm">{item.text}</p>
        {item.statements.map((statement, i) => (
          <div key={i} className="flex flex-col gap-1.5">
            <p className="type-ui-sm">{statement.text}</p>
            {statement.refs.map((ref) => (
              <Reference key={refKey(ref)} value={ref} />
            ))}
          </div>
        ))}
      </div>
    )
  }

  const notes = network.notes.filter((n) => item.noteIds.includes(n.id))
  const target = item.proposal
    ? sectionById.get(item.proposal.sectionId)
    : undefined
  const proposal = item.proposal
  const proposals =
    target?.values.find((c) => c.attribute === proposal?.attribute)
      ?.proposals ?? 0

  return (
    <div className="flex flex-col gap-2.5">
      <p className="type-ui-sm">{item.text}</p>
      {notes.map((note) => (
        <Note
          key={note.id}
          number={note.number}
          quote={[note.quote, note.source].filter(Boolean).join("  ")}
        >
          {note.text}
        </Note>
      ))}
      {target && proposal && proposals > 0 && (
        <ProposalLink
          onClick={() => selectAttribute(target.id, proposal.attribute)}
        >
          {plural(proposals, "proposal")} in the property panel
        </ProposalLink>
      )}
      <div className="flex gap-0.5">
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="Copy the answer"
          className="text-muted-foreground"
        >
          <Icon name="copy" className="size-3" />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="Ask again"
          className="text-muted-foreground"
        >
          <Icon name="redo" className="size-3" />
        </Button>
      </div>
    </div>
  )
}

export function AgentPanel() {
  const { network } = useStudioData()
  const asked = useStudio((s) => s.agentAsked)
  const draft = useStudio((s) => s.agentDraft)
  const draftTags = useStudio((s) => s.agentDraftTags)
  const sent = useStudio((s) => s.sentQuestions)
  // Keep the newest question and its line in view, as the conversation on
  // store's data does.
  const logRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const log = logRef.current
    if (log) log.scrollTop = log.scrollHeight
  }, [sent.length])
  const send = useStudio((s) => s.sendQuestion)
  const messageRef = useRef<HTMLTextAreaElement>(null)
  // While the Agent is open, what is selected is what the next question is
  // about (the owner, 2026-11-22): it goes along as it is selected, beside what
  // was attached by hand, and goes when nothing is selected. A
  // claim or a source handed over is more exact than the selection: then the
  // selection is not added to it.
  const selection = useStudio((s) => s.selection)
  const selected = useSelectionAttachments()
  const attachSelection = useStudio((s) => s.attachSelection)
  const exact = useStudio((s) => s.agentRefs.length > 0)
  const mirrored = useRef<ReadonlySet<string> | null>(null)
  useEffect(() => {
    if (selection.size === 0) {
      mirrored.current = null
      attachSelection([])
      return
    }
    if (exact) {
      if (mirrored.current === null) mirrored.current = selection
      else if (mirrored.current !== selection) attachSelection([])
      return
    }
    // Only a change of selection attaches. Once sent, or taken off by the
    // person, the same selection is not put back: a follow-up is about the
    // last question's things anyway, and a removed attachment stays removed.
    if (mirrored.current === selection) return
    const first = mirrored.current === null
    mirrored.current = selection
    // A selection the chat made is not attached (it may be the whole
    // network): "these" reads it from what the question says of the screen.
    if (useStudio.getState().chatView?.selection === selection) {
      if (!first) attachSelection([])
      return
    }
    attachSelection(selected)
    // `selected` is derived from `selection`; listing it would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selection, exact, attachSelection])
  // On store's data the Agent service answers; on the sample nothing does.
  const fromStore = dataSource() === "store"

  // A message the Agent could not take stays in the box; this says why, for
  // as long as the reason holds.
  const [held, setHeld] = useState<"working" | "down" | null>(null)
  // A message sent while the Agent answers waits here, with what was attached,
  // and goes as soon as the Agent is free (plan 2026-11-24-001, B). One at a time.
  const [waiting, setWaiting] = useState<Waiting | null>(null)
  const putBack = (
    { message, tags, written }: Waiting,
    into = useStudio.getState().networkKey
  ) => {
    const s = useStudio.getState()
    if (into === s.networkKey)
      s.putBack({ ...written, agentDraft: message, agentDraftTags: tags })
  }
  const questionOf = (
    { message, tags, written }: Waiting,
    details?: DetailLookup
  ) => {
    const sent = asSent(message, tags)
    return buildQuestion({
      words: sent.words,
      tagged: sent.tags,
      sections: attachedToQuestion(written),
      refs: written.agentRefs,
      network,
      details,
    })
  }
  const sendNow = (agent: Agent, waiting: Waiting) => {
    const on = useStudio.getState().networkKey
    // A claim, a source or a proposal goes by its id: the sections they are on
    // are read first, if they are not yet.
    const sectionIds = [
      ...new Set(
        waiting.written.agentRefs.flatMap((ref) =>
          ref.kind === "claim"
            ? ref.owner === "section"
              ? [ref.ownerId]
              : []
            : [ref.sectionId]
        )
      ),
    ]
    void ensureDetails(sectionIds).then((details) => {
      const question = { ...questionOf(waiting, details), view: waiting.view }
      // If it never gets an answer, the words and what was attached come back
      // to the box.
      void agent.ask(question, () => {
        // Never over words the person has typed since.
        if (messageRef.current?.value.trim()) return
        putBack(waiting, on)
      })
    })
  }
  const [tagged, setTagged] = useState(false)
  const typedRef = useRef<{
    message: string
    tags: readonly Tag<Mentioned>[]
  }>({ message: "", tags: [] })

  const composer = (agent: Agent | null) => (
    <div
      className="flex shrink-0 flex-col gap-2 px-3 pb-3"
      onKeyDown={(event) => {
        const { agentPicking, setAgentPicking } = useStudio.getState()
        if (event.key !== "Escape" || !agentPicking) return
        event.preventDefault()
        event.stopPropagation()
        setAgentPicking(false)
      }}
    >
      {waiting && agent?.working && (
        <DoneLine sentence="The Agent is still answering. Your message is sent when it finishes." />
      )}
      {held === "working" && agent?.working && (
        <DoneLine sentence="The Agent is still answering. Your message waits here." />
      )}
      {agent && waiting && (
        <SendWhenFree
          working={agent.busy}
          onFree={() => {
            setWaiting(null)
            sendNow(agent, waiting)
          }}
        />
      )}
      {held === "down" && fromStore && !agent && (
        <DoneLine sentence="The Agent is not running. Your message waits here." />
      )}
      <AgentContextCard tagged={tagged} />
      <ChatComposer
        placeholder={AGENT_PLACEHOLDER}
        lastAnswer={
          agent?.turns.findLast((turn) => turn.answer)?.answer?.statements
        }
        onTagged={setTagged}
        onWritten={(message, tags) => {
          typedRef.current = { message, tags }
        }}
        inputRef={messageRef}
        onStop={agent?.working ? () => void agent.stop() : undefined}
        draft={
          draft === null
            ? undefined
            : { text: draft, tags: draftTags, nonce: asked }
        }
        onSend={(message, tags) => {
          const s = useStudio.getState()
          // What the screen shows, in counts and words: so "these" has a
          // meaning; and where the map is, unless it was taken off the card: so
          // "here" has one. Read on Send, also for a message that waits.
          const map_view = mapViewNow(tags.length > 0)
          const view: Looking = {
            ...lookingOf(s, network, s.filtersLeftOut),
            ...(map_view ? { map_view } : {}),
          }
          const next: Waiting = { message, tags, written: writtenNow(s), view }
          if (agent) {
            if (agent.busy) {
              // One message waits at a time; a second stays in the box.
              if (waiting) {
                setHeld("working")
                return false
              }
              setWaiting(next)
              s.clearAgentDraft()
              return
            }
            setHeld(null)
            sendNow(agent, next)
            s.clearAgentDraft()
            return
          }
          // On store's data only the service answers: while it is down or
          // starting nothing would show the question, so it is not taken.
          if (fromStore) {
            setHeld("down")
            return false
          }
          send({
            question: questionOf(next),
            attachments: attachedToQuestion(s),
            refs: s.agentRefs,
          })
        }}
      />
    </div>
  )

  // "Ask the Agent" hands over references and expects to type next.
  useEffect(() => {
    // Once per hand-over, even when the panel opens for it or opens again.
    const s = useStudio.getState()
    if (asked === s.agentAskFocused) return
    s.agentAskTaken()
    messageRef.current?.focus()
  }, [asked])

  const regions = use(RegionsContext)
  const collapse = regions ? () => regions.toggle("agent") : undefined
  const firstWords =
    sent[0]?.question.words ??
    network.agentThread.find((item) => item.kind === "user")?.text
  return (
    <>
      {!fromStore && (
        <AgentHeader title={firstWords ?? "New chat"} onCollapse={collapse} />
      )}
      {INBOX_SHOWN && <AgentInbox />}
      {fromStore ? (
        <Suspense
          fallback={
            <>
              <AgentHeader title={null} onCollapse={collapse} />
              <div className="flex min-h-0 flex-1 flex-col px-3 pt-2 pb-3">
                <SkeletonThread />
              </div>
              {composer(null)}
            </>
          }
        >
          <AgentConversation
            onCollapse={collapse}
            composer={(agent) => composer(agent)}
            // What is typed, and a message waiting to be sent, go to the next
            // chat's box: never sent into it, never lost.
            onLeave={(first) => {
              const s = useStudio.getState()
              const typed = typedRef.current
              // The first chat to open takes the cursor from nobody.
              if (first && !waiting && !typed.message) return
              const before =
                waiting && typed.message.trim()
                  ? `${waiting.message}

`
                  : (waiting?.message ?? "")
              setWaiting(null)
              s.putBack({
                ...(waiting?.written ?? writtenNow(s)),
                agentDraft: before + typed.message || null,
                agentDraftTags: [
                  ...(waiting?.tags ?? []),
                  ...typed.tags.map((tag) => ({
                    ...tag,
                    start: tag.start + before.length,
                    end: tag.end + before.length,
                  })),
                ],
              })
            }}
          />
        </Suspense>
      ) : (
        <>
          <div
            ref={logRef}
            role="log"
            aria-label="Conversation with the Agent"
            className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain px-3 pt-2 pb-3"
          >
            {network.agentThread.map((item, i) => (
              <ThreadEntry key={i} item={item} />
            ))}
            {sent.map((question, i) => (
              <Sent key={i} sent={question} />
            ))}
            {network.agentThread.length === 0 && sent.length === 0 && (
              <EmptyChat />
            )}
            <StudioWaitingRows />
          </div>
          {composer(null)}
        </>
      )}
    </>
  )
}
