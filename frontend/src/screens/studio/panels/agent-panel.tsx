import { Suspense, lazy, use, useEffect, useRef, useState } from "react"

import { AgentHeader } from "@/components/agent-header"
import { SkeletonThread } from "@/components/skeleton-thread"
import { Attachment } from "@/components/attachment"
import { Chip } from "@/components/chip"
import { Composer } from "@/components/composer"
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
} from "@/data/question"
import type { ThreadItem } from "@/data/schema"

import { ensureDetails, useDetailLookup } from "@/data/detail-store"
import { dataSource } from "@/data/load-network"

import { useSelectionAttachments } from "../add-to-agent"
import { RegionsContext } from "../left-panel-context"
import type { Agent } from "./agent-conversation"
import { loadAgentConversation } from "./agent-conversation-code"
import { StudioWaitingRows } from "./studio-waiting-rows"
import { AgentInbox } from "./agent-inbox"
import { INBOX_SHOWN } from "./inbox-shown"
import { AGENT_PLACEHOLDER } from "./agent-placeholder"
import { AttachPicker } from "./attach-picker"
import { AgentContextCard } from "./agent-context-card"
import { SendWhenFree } from "./send-when-free"
import { useRevealSection, useStudioData } from "../studio-data"
import { lookingOf } from "../looking"
import { mapViewNow, useMapViewChip, useNameMapView } from "../use-map-view"
import { useStudio, type SentQuestion } from "../studio-store"
import { useWords } from "../words-context"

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
  words: string
  attachments: ReturnType<typeof useStudio.getState>["agentAttachments"]
  refs: AgentRef[]
  /** What the screen showed, and where the map was, when Send was pressed. */
  view: Looking
}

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
      showPipelines()
      selectPipeline(
        ref.ownerId,
        members.map((s) => s.id)
      )
      requestFit(unionBounds(members.map((s) => geometryBounds(s.geometry))))
      return
    }
    const sectionId = ref.kind === "claim" ? ref.ownerId : ref.sectionId
    const section = network.sections.find((s) => s.id === sectionId)
    if (!section) return
    reveal(section.id)
    selectAttribute(section.id, ref.attribute)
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
      className="self-start rounded-xl text-left transition-colors duration-100 outline-none focus-visible:ring-2 focus-visible:ring-ring/50 hover:[&>div]:bg-muted"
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
        <div className="flex flex-wrap justify-end gap-1.5">
          <AttachmentChips items={sent.attachments} refs={sent.refs} />
        </div>
        <YourMessage>{sent.question.words}</YourMessage>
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

/**
 * What is attached to the question being written, as chips (Figma Composer,
 * `8:919`); each can come off. The network is not a chip: the top bar names
 * it, and a chip that cannot come off only repeated it (the owner,
 * 2026-12-13).
 */
function PendingAttachments() {
  const items = useStudio((s) => s.agentAttachments)
  const refs = useStudio((s) => s.agentRefs)
  const detach = useStudio((s) => s.detachFromAgent)
  const detachRef = useStudio((s) => s.detachRef)
  return (
    <>
      <AttachmentChips
        items={items}
        refs={refs}
        onRemove={detach}
        onRemoveRef={detachRef}
      />
      <MapViewChip />
    </>
  )
}

/**
 * Where the map is, as a chip on the question being written (Figma
 * `122:291`, "In the composer"): it goes with the next question unless taken
 * off, and comes back for the one after. Nothing of the map is sent that is
 * not shown here.
 */
function MapViewChip() {
  useNameMapView()
  const chip = useMapViewChip()
  const leaveOut = useStudio((s) => s.leaveOutMapView)
  if (!chip) return null
  const { value, note } = chip
  return (
    <Chip
      kind="selection"
      onRemove={leaveOut}
      removeLabel={`Do not send the map view, ${value.toLowerCase()}`}
    >
      <span title={`The map view, ${note}`}>{value}</span>
    </Chip>
  )
}

/** Chips for attached sections and finer things, removable while written. */
function AttachmentChips({
  items,
  refs,
  onRemove,
  onRemoveRef,
}: {
  items: SentQuestion["attachments"]
  refs: readonly AgentRef[]
  onRemove?: (pipelineId: string) => void
  onRemoveRef?: (key: string) => void
}) {
  const w = useWords()
  const { network, summaryById, sectionById, everySection } = useStudioData()
  const details = useDetailLookup()
  const groupById = new Map(everySection.map((g) => [g.id, g]))
  const chips = items.map((item) => {
    const summary =
      summaryById.get(item.pipelineId) ?? groupById.get(item.pipelineId)
    const remove = onRemove ? () => onRemove(item.pipelineId) : undefined
    const total = summary?.sections.length ?? 0
    const count = item.sectionIds === "all" ? total : item.sectionIds.length
    // One section reads best by its own name.
    const only =
      item.sectionIds !== "all" && item.sectionIds.length === 1
        ? sectionById.get(item.sectionIds[0])
        : undefined
    // A group of another grouping (attached, then the list was regrouped):
    // its sections are still what was attached.
    if (!summary && item.sectionIds === "all") return null
    const words = only
      ? sectionLabel(only)
      : !summary
        ? plural(count, "section")
        : summary.unassigned
          ? `${summary.name} · ${plural(count, "section")}`
          : count === total
            ? `${summary.name} · whole ${w.line}`
            : `${summary.name} · ${count} of ${plural(total, "section")}`
    return (
      <Chip
        key={item.pipelineId}
        kind="selection"
        onRemove={remove}
        removeLabel={remove ? `Remove ${words}` : undefined}
      >
        {words}
      </Chip>
    )
  })
  return (
    <>
      {chips}
      {refs.map((ref) => {
        const key = refKey(ref)
        const { title, meta } = refWords(ref, network, details)
        const words = meta ? `${title} · ${meta}` : title
        return (
          <Chip
            key={key}
            kind="selection"
            onRemove={onRemoveRef ? () => onRemoveRef(key) : undefined}
            removeLabel={onRemoveRef ? `Remove ${words}` : undefined}
          >
            {words}
          </Chip>
        )
      })}
    </>
  )
}

export function AgentPanel() {
  const { network } = useStudioData()
  const size = useWords().size
  const asked = useStudio((s) => s.agentAsked)
  const draft = useStudio((s) => s.agentDraft)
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
  // about (the owner, 2026-11-22): it is attached as it is selected, and again
  // after a question is sent, so a follow-up is about the same thing. Nothing
  // selected leaves the attachments as they are (the picker still adds). A
  // claim or a source handed over is more exact than the selection: then the
  // selection is not added to it.
  const selection = useStudio((s) => s.selection)
  const selected = useSelectionAttachments()
  const attachSelection = useStudio((s) => s.attachSelection)
  const exact = useStudio((s) => s.agentRefs.length > 0)
  const mirrored = useRef<ReadonlySet<string> | null>(null)
  useEffect(() => {
    if (selection.size === 0 || exact) return
    // Only a change of selection attaches. Once sent, or taken off by the
    // person, the same selection is not put back: a follow-up is about the
    // last question's things anyway, and a removed attachment stays removed.
    if (mirrored.current === selection) return
    mirrored.current = selection
    // A selection the chat made is not attached (it may be the whole
    // network): "these" reads it from what the question says of the screen.
    if (useStudio.getState().chatView?.selection === selection) return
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
  const sendNow = (
    agent: Agent,
    { words, attachments, refs, view }: Waiting
  ) => {
    // A claim, a source or a proposal goes by its id: the sections they are on
    // are read first, if they are not yet.
    const sectionIds = [
      ...new Set(
        refs.flatMap((ref) =>
          ref.kind === "claim"
            ? ref.owner === "section"
              ? [ref.ownerId]
              : []
            : [ref.sectionId]
        )
      ),
    ]
    void ensureDetails(sectionIds).then((details) => {
      const question = {
        ...buildQuestion({
          words,
          sections: attachments,
          refs,
          network,
          details,
        }),
        view,
      }
      // If it never gets an answer, the words and what was attached come back
      // to the box.
      void agent.ask(question, () => {
        // Never over words the person has typed since.
        if (messageRef.current?.value.trim()) return
        useStudio.getState().askAgent(attachments, { refs, words })
      })
    })
  }
  // The attach picker is open above the message.
  const [picking, setPicking] = useState(false)

  const composer = (agent: Agent | null) => (
    <div className="flex shrink-0 flex-col gap-2 px-3 pb-3">
      {waiting && agent?.working && (
        <DoneLine sentence="The Agent is still answering. Your message is sent when it finishes." />
      )}
      {held === "working" && agent?.working && (
        <DoneLine sentence="The Agent is still answering. Your message waits here." />
      )}
      {agent && waiting && (
        <SendWhenFree
          working={agent.working}
          onFree={() => {
            setWaiting(null)
            sendNow(agent, waiting)
          }}
        />
      )}
      {held === "down" && fromStore && !agent && (
        <DoneLine sentence="The Agent is not running. Your message waits here." />
      )}
      <AgentContextCard />
      <Composer
        placeholder={AGENT_PLACEHOLDER}
        attachments={<PendingAttachments />}
        onAttach={() => setPicking(true)}
        picker={
          picking && (
            <AttachPicker
              onClose={() => {
                setPicking(false)
                messageRef.current?.focus()
              }}
            />
          )
        }
        inputRef={messageRef}
        onStop={agent?.working ? () => void agent.stop() : undefined}
        draft={draft === null ? undefined : { text: draft, nonce: asked }}
        onSend={(words) => {
          const s = useStudio.getState()
          const attachments = s.agentAttachments
          const refs = s.agentRefs
          // What the screen shows, in counts and words: so "these" has a
          // meaning; and where the map is, unless its chip was taken off: so
          // "here" has one. Read on Send, also for a message that waits.
          const map_view = mapViewNow()
          const view: Looking = {
            ...lookingOf(s, network, size),
            ...(map_view ? { map_view } : {}),
          }
          if (agent) {
            if (agent.working) {
              // One message waits at a time; a second stays in the box.
              if (waiting) {
                setHeld("working")
                return false
              }
              setWaiting({ words, attachments, refs, view })
              s.clearAgentDraft()
              return
            }
            setHeld(null)
            sendNow(agent, { words, attachments, refs, view })
            s.clearAgentDraft()
            return
          }
          const question = buildQuestion({
            words,
            sections: attachments,
            refs,
            network,
          })
          // On store's data only the service answers: while it is down or
          // starting nothing would show the question, so it is not taken.
          if (fromStore) {
            setHeld("down")
            return false
          }
          send({ question, attachments, refs })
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
            // A message waiting to be sent goes back to the box, not into a
            // chat being cleared.
            onClear={() => {
              if (!waiting) return
              const { attachments, refs, words } = waiting
              setWaiting(null)
              useStudio.getState().askAgent(attachments, { refs, words })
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
