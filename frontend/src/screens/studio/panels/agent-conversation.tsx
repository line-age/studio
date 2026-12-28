import {
  use,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react"

import { AgentHeader } from "@/components/agent-header"
import { DoneAction, DoneLine } from "@/components/done-line"
import { SkeletonThread } from "@/components/skeleton-thread"
import { toastFailed } from "@/components/toast"
import { TaggedWords } from "@/components/tagged-words"
import { WaitingLine } from "@/components/waiting-line"
import { WaitingRow } from "@/components/waiting-row"
import { YourMessage } from "@/components/your-message"
import {
  geometryBounds,
  intersects,
  pipelineLabel,
  plural,
  sectionLabel,
  unionBounds,
} from "@/data/derive"
import { shortId } from "@/data/short-id"
import { Icon } from "@/components/icons/icon"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  ATTRIBUTE_LABEL,
  type AgentAnswerRef,
  type AgentStatement,
  type AgentStep,
} from "@/data/agent/answer"
import {
  readChat,
  useAgent,
  useSharedThread,
  type AgentTurn,
} from "@/data/agent/use-agent"
import { stopChat } from "@/data/agent/chats"
import { useChats } from "@/data/agent/use-chats"
import { networkKey, wordsOf } from "@/data/network-words"
import type { Question, SearchChange } from "@/data/question"
import { useSession } from "@/data/session-context"
import type { Section } from "@/data/schema"

import { escapesUsed, useReportAgentActivity } from "../agent-activity"
import { useRevealSection, useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import { AgentSources } from "./agent-sources"
import { AskedReferences } from "./agent-references"
import { ChatsList } from "./chats-list"
import {
  PipelineOfSection,
  ProposeOutcomes,
  type ProposeOutcome,
} from "./agent-finding"
import {
  AgentCards,
  CardQuestion,
  drawnStatements,
  changeOf,
  isPress,
  outcomesIn,
  searchesIn,
  shownOfSearch,
  waitingIn,
  waysTakenIn,
  WaysTaken,
  type AgentCardsValue,
} from "./agent-cards"
import {
  AgentStatementView,
  ProposeFinding,
  type Things,
} from "./agent-statement"
import { AgentSteps } from "./agent-steps"
import { StepEnd } from "../widgets/step-end"
import { useChatScroll } from "./use-chat-scroll"
import { useAcceptQueue, type Accepting } from "./use-accept-queue"
import { forgetOutcomes, useOutcomeQueue } from "./use-outcome-queue"
import { EmptyChat } from "./empty-chat"
import { STATEMENT_KINDS } from "./statement-kinds"
import { StudioWaitingRows } from "./studio-waiting-rows"
import { Waits } from "./waits"

/** Where Esc has its own work: it leaves a field, or closes a menu or a dialog. */
const OWN_ESCAPE =
  "input, textarea, select, [contenteditable], [role=dialog], [role=alertdialog], [role=menu], [role=listbox]"

/*
 * The conversation with the Agent service, on store's data. Every answer shown
 * was checked by the service against what it read from store; each statement
 * lists what it rests on, and a click opens that thing. The Agent never moves
 * the screen itself.
 */

function useBringIntoView(): (sections: readonly Section[]) => void {
  const requestFit = useStudio((s) => s.requestFit)
  return (sections) => {
    const bounds = unionBounds(sections.map((s) => geometryBounds(s.geometry)))
    const { view } = useStudio.getState()
    if (bounds && !(view && intersects(view, bounds))) requestFit(bounds)
  }
}

function useOpenAgentRef(): (ref: AgentAnswerRef) => void {
  const { network } = useStudioData()
  const selectAttribute = useStudio((s) => s.selectAttribute)
  const selectSection = useStudio((s) => s.selectSection)
  const selectPipeline = useStudio((s) => s.selectPipeline)
  const showPipelines = useStudio((s) => s.showPipelines)
  const reveal = useRevealSection()
  const bringIntoView = useBringIntoView()
  const setClicked = useStudio((s) => s.setClicked)
  const setRightTab = useStudio((s) => s.setRightTab)
  return (ref) => {
    const featureId = ref.type === "feature" ? ref.id : ref.feature_id
    if (!featureId) return
    const pipeline = network.pipelines.find((p) => p.id === featureId)
    if (pipeline) {
      // What a reference names is clicked: Details shows it (redesign).
      if (!setClicked({ kind: "pipeline", id: pipeline.id })) return
      setRightTab("details")
      const members = network.sections.filter(
        (s) => s.pipelineId === pipeline.id
      )
      showPipelines()
      selectPipeline(
        pipeline.id,
        members.map((s) => s.id)
      )
      bringIntoView(members)
      return
    }
    const section = network.sections.find((s) => s.id === featureId)
    if (!section) return
    const label = ref.attribute ? ATTRIBUTE_LABEL[ref.attribute] : undefined
    if (!setClicked({ kind: "section", id: section.id })) return
    setRightTab("details")
    // A source's number opens its fact, with its claims and sources, in Details;
    // reading is not selecting, and the map stays where it is.
    if (ref.type === "claim" && label) {
      selectAttribute(section.id, label, true)
      return
    }
    reveal(section.id)
    if (label) selectAttribute(section.id, label)
    else selectSection(section.id)
    bringIntoView([section])
  }
}

/** The attached section a statement is about, if one: grouping several. */
function sectionOf(
  statement: AgentStatement,
  attached: ReadonlySet<string>
): string | null {
  for (const ref of statement.refs) {
    const id = ref.type === "feature" ? ref.id : ref.feature_id
    if (id && attached.has(id)) return id
  }
  return null
}

/**
 * The statements of an answer. About several sections, they are grouped under
 * each section's name, in the order the answer gives them; attached sections
 * it did not go into are listed after, each opens on its own.
 */
function AnswerBody({
  turn,
  name,
  open,
  things,
}: {
  turn: AgentTurn & { answer: NonNullable<AgentTurn["answer"]> }
  name: (id: string) => string | null
  open: (ref: AgentAnswerRef) => void
  things: Things
}) {
  const carried = turn.answer.carried ?? []
  // What the answer is about: what was attached, or what was carried over.
  const attached =
    turn.question.about.length > 0
      ? turn.question.about.flatMap((i) =>
          i.kind === "section" && i.id ? [i.id] : []
        )
      : carried.map((ref) => ref.id)
  const statements = turn.answer.statements
  // A fixed line (a question back, a refusal, a failure, something it cannot
  // do yet, what it can do) is the whole answer. So is an answer the Agent
  // wrote in its own words: it reads as written, never cut up by section. So
  // is one about the chat itself: the earlier questions, or one asked again
  // (its line, then its answer).
  const fixed = statements.some((s) => STATEMENT_KINDS[s.kind].whole)
  const from = carried.length > 0 && (
    <p className="type-ui-xs text-muted-foreground">
      About{" "}
      {carried.map((ref, i) => (
        <span key={ref.id}>
          {i > 0 && (i === carried.length - 1 ? " and " : ", ")}
          <button
            type="button"
            onClick={() => open(ref)}
            className="rounded-sm text-primary underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            {name(ref.id) ?? ref.label ?? "a section"}
          </button>
        </span>
      ))}
      , from your last question.
    </p>
  )
  if (attached.length < 2 || fixed)
    return (
      <AgentSources statements={statements} name={name} open={open}>
        {from}
        {statements.map((statement, i) => (
          <AgentStatementView
            key={i}
            statement={statement}
            name={name}
            open={open}
            // The one thing asked about is "it" in the sentence: no link for it.
            subject={attached.length === 1 ? attached[0] : undefined}
            things={things}
          />
        ))}
      </AgentSources>
    )
  const set = new Set(attached)
  const groups: { id: string | null; items: AgentStatement[] }[] = []
  for (const statement of statements) {
    const id = sectionOf(statement, set) ?? groups.at(-1)?.id ?? null
    const group = groups.find((g) => g.id === id)
    if (group) group.items.push(statement)
    else groups.push({ id, items: [statement] })
  }
  const rest = attached.filter((id) => !groups.some((g) => g.id === id))
  const openSection = (id: string) => open({ type: "feature", id })
  return (
    <AgentSources statements={statements} name={name} open={open}>
      {groups.map((group) => {
        const id = group.id
        return (
          <section
            key={group.id ?? "none"}
            aria-label={group.id ? (name(group.id) ?? undefined) : undefined}
            className="flex flex-col gap-2.5 border-t border-border-subtle pt-3"
          >
            {group.id && (
              <button
                type="button"
                onClick={() => id && openSection(id)}
                className="flex items-center gap-1 self-start rounded-sm type-ui-sm-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Icon name="line" className="size-3.5" />
                {name(group.id) ?? shortId(group.id)}
              </button>
            )}
            {group.items.map((statement, i) => (
              <AgentStatementView
                key={i}
                statement={statement}
                name={name}
                open={open}
                things={things}
              />
            ))}
          </section>
        )
      })}
      {rest.length > 0 && (
        <section className="flex flex-col gap-2 border-t border-border-subtle pt-3">
          <p className="type-ui-sm">
            {rest.length === 1
              ? "1 more section is not in this answer."
              : `${rest.length} more sections are not in this answer.`}{" "}
            Open one, or ask about it.
          </p>
          <div className="flex flex-wrap gap-1">
            {rest.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => openSection(id)}
                className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Badge variant="outline">{name(id) ?? shortId(id)}</Badge>
              </button>
            ))}
          </div>
        </section>
      )}
    </AgentSources>
  )
}

const EDITING = "studio-editing"

/** From this many turns the header suggests starting fresh. */
const LONG_CHAT_TURNS = 12

/** What came of each Propose, by finding handle, from the turns that asked. */
function outcomesOf(
  turns: readonly AgentTurn[],
  working: boolean
): Map<string, ProposeOutcome> {
  const outcomes = new Map<string, ProposeOutcome>()
  turns.forEach((turn, i) => {
    const handle = turn.question.action?.finding
    if (!handle) return
    const first = turn.answer?.statements[0]
    if (first?.kind === "proposed")
      outcomes.set(handle, { state: "proposed", text: first.text })
    else if (first) outcomes.set(handle, { state: "refused", text: first.text })
    else if (working && i === turns.length - 1)
      outcomes.set(handle, { state: "pending" })
  })
  return outcomes
}

/** A search was started and nothing came back from it: it was stopped. */
function searchLeftUnfinished(statements: readonly AgentStatement[]): boolean {
  const started = statements.findIndex(
    (s) => s.kind === "citation_request" && s.request
  )
  return (
    started >= 0 &&
    !statements
      .slice(started + 1)
      .some((s) => ["finding", "searched", "worked_out"].includes(s.kind))
  )
}

function Turn({
  turn,
  working,
  last,
  liveSteps,
  stop,
}: {
  turn: AgentTurn
  working: boolean
  last: boolean
  liveSteps: readonly AgentStep[]
  /** Stops the Agent while it works. */
  stop: () => void
}) {
  const { network, sectionById } = useStudioData()
  const open = useOpenAgentRef()
  const pointAtMany = useStudio((s) => s.pointAtMany)
  useEffect(() => () => pointAtMany(null), [pointAtMany])
  const name = (id: string) => {
    const section = sectionById.get(id)
    if (section) return sectionLabel(section)
    return network.pipelines.find((p) => p.id === id)?.name ?? null
  }
  const things: Things = {
    isPipeline: (id) => network.pipelines.some((p) => p.id === id),
    point: (id) =>
      pointAtMany(
        id === null
          ? null
          : sectionById.has(id)
            ? [id]
            : network.sections
                .filter((s) => s.pipelineId === id)
                .map((s) => s.id)
      ),
  }
  const action = turn.question.action?.kind
  // A next step pressed: the card it brought follows the line,
  // with no message of the person's above it.
  if (action === "way") {
    if (!turn.answer) return null
    return (
      <div
        className="flex flex-col gap-3"
        role="article"
        aria-label="The Agent's answer"
      >
        <AnswerBody
          turn={{ ...turn, answer: turn.answer }}
          name={name}
          open={open}
          things={things}
        />
      </div>
    )
  }
  // A press is drawn on its card, not as a message (plan 2026-11-23-001, D2).
  // A search's own findings follow the card that started it.
  if (action === "search") {
    const shown = shownOfSearch(turn)
    const answer = turn.answer
    if (shown.length === 0 || !answer) return null
    return (
      <div
        className="flex flex-col gap-3"
        role="article"
        aria-label="What the search found"
      >
        <AnswerBody
          turn={{ ...turn, answer: { ...answer, statements: shown } }}
          name={name}
          open={open}
          things={things}
        />
      </div>
    )
  }
  if (isPress(turn)) return null
  const now = last && working && !turn.answer
  // A search goes on after its first lines are shown: its steps stay live.
  const searchingNow = last && working && turn.answer !== null
  return (
    <>
      <div className="flex flex-col items-end gap-1.5">
        <AskedReferences question={turn.question} />
        <YourMessage>
          <TaggedWords
            words={turn.question.words}
            tags={turn.question.tags ?? []}
          />
        </YourMessage>
      </div>
      {turn.answer ? (
        <div
          className="flex flex-col gap-3"
          role="article"
          aria-label="The Agent's answer"
        >
          <AgentSteps
            steps={searchingNow ? liveSteps : turn.steps}
            working={searchingNow}
            onStop={stop}
          />
          <CardQuestion value={turn.question}>
            <AnswerBody
              turn={{ ...turn, answer: turn.answer }}
              name={name}
              open={open}
              things={things}
            />
          </CardQuestion>
          {!searchingNow && searchLeftUnfinished(turn.answer.statements) && (
            <DoneLine sentence="Stopped before the search finished. Nothing was written." />
          )}
        </div>
      ) : now ? (
        <AgentSteps steps={liveSteps} working onStop={stop} />
      ) : (
        <StoppedLine question={turn.question} />
      )}
    </>
  )
}

/**
 * A question the Agent stopped on before it answered (Stopped): nothing was
 * written, and Go on asks it again.
 */
function StoppedLine({ question }: { question: Question }) {
  const cards = use(AgentCards)
  const ask = cards.ask
  return (
    <StepEnd
      ending="stopped"
      sentence="Stopped before an answer. Nothing was changed."
      onPress={ask ? () => ask(question) : undefined}
    />
  )
}

export type Agent = ReturnType<typeof useAgent> & {
  /**
   * Nothing is sent now: it is answering, what the chat holds is still being
   * read (it may be answering), or the chat is being deleted.
   */
  busy: boolean
}

/** One of the person's chats, as its conversation shows it in the head. */
interface SavedChat {
  threadId: string
  /** Its name in the list; without, its first question names it. */
  name?: string
  /** Goes back to the list of chats. */
  onChats: () => void
  onNewChat: () => void
  /** Something was asked in it before it was opened. */
  asked: boolean
  /** It is being deleted. */
  ending: boolean
  /** Ends the answer being worked on in it. */
  stop: () => Promise<unknown>
}

/**
 * The live conversation, then the composer. Remounted for another chat, and
 * after "Clear chat".
 */
function Conversation({
  saved,
  onCleared,
  onLeave,
  onCollapse,
  composer,
}: {
  /** The saved chat it is; without, the one chat of someone not signed in. */
  saved?: SavedChat
  onCleared?: () => void
  onLeave?: (first: boolean) => void
  onCollapse?: () => void
  composer: (agent: Agent) => React.ReactNode
}) {
  const live = useAgent(saved?.threadId, saved?.stop)
  const agent: Agent = {
    ...live,
    busy: live.working || live.reading || (saved?.ending ?? false),
  }
  const stop = () =>
    void agent
      .stop()
      .catch(() =>
        toastFailed(
          "Couldn't stop the answer",
          "The Agent did not answer, so it may still be working. Try again."
        )
      )
  useReportAgentActivity(
    agent.searching ? "searching" : agent.working ? "thinking" : "idle"
  )
  const { network, sectionById, reload, change } = useStudioData()
  const [confirmClear, setConfirmClear] = useState(false)
  // A hint, not a warning: the Agent reads no earlier turn, so a long chat does
  // not make answers worse; it buries the current turn and loads slower.
  const long = agent.turns.length >= LONG_CHAT_TURNS
  const last = agent.turns.at(-1)
  const editing = useStudio((s) => s.editing)
  const { logRef, onScroll, unseen, showNewest } = useChatScroll({
    asked: agent.turns.findLast((turn) => !turn.question.action)?.id,
    answered: agent.turns.findLast((turn) => drawnStatements(turn).length > 0)
      ?.id,
    editing: editing && JSON.stringify(editing),
    progress: [
      agent.turns.length,
      last?.answer?.statements.length,
      agent.working,
      agent.liveSteps.length,
    ].join(),
  })
  const waiting = [...waitingIn(agent.turns), ...(editing ? [EDITING] : [])]
  const shownWaiting = useRef<string | null>(null)
  const showWaiting = () => {
    const at = waiting.indexOf(shownWaiting.current ?? "")
    const id = waiting[(at + 1) % waiting.length]
    shownWaiting.current = id
    const card = [
      ...(logRef.current?.querySelectorAll<HTMLElement>("[data-waits]") ?? []),
    ].find((element) => element.dataset.waits === id)
    card?.scrollIntoView({ block: "nearest" })
    card?.focus({ preventScroll: true })
  }
  // After a finding is proposed, store holds a new candidate claim: read again.
  const reloaded = useRef<string | null>(null)
  useEffect(() => {
    if (!last?.answer || reloaded.current === last.id) return
    if (last.answer.statements.some((s) => s.kind === "proposed")) {
      reloaded.current = last.id
      reload()
    }
  }, [last, reload])
  const propose = agent.busy
    ? null
    : (handle: string, target?: string) =>
        void agent.ask({
          words: `Propose ${handle}`,
          about: [],
          network: networkKey(network),
          action: {
            kind: "propose",
            finding: handle,
            ...(target && { target }),
          },
        })
  // The pipeline a finding's section is confirmed part of, for an owner.
  const pipelineOf = (sectionId: string) => {
    const pipelineId = sectionById.get(sectionId)?.pipelineId
    const pipeline = network.pipelines.find((p) => p.id === pipelineId)
    return pipeline ? { id: pipeline.id, name: pipelineLabel(pipeline) } : null
  }
  const askAgent = useStudio((s) => s.askAgent)
  // The turn answered while this visit watched: a change to the view in it
  // is made without a press. A turn the thread already held on load never is.
  const sawWorking = useRef(false)
  const [arrived, setArrived] = useState<string | null>(null)
  useEffect(() => {
    if (agent.working) {
      sawWorking.current = true
    } else if (sawWorking.current) {
      sawWorking.current = false
      setArrived(last?.id ?? null)
    }
  }, [agent.working, last?.id])
  const [toAccept, setToAccept] = useState<readonly Accepting[]>([])
  const report = useOutcomeQueue(
    agent,
    networkKey(network),
    saved?.threadId,
    toAccept.length > 0
  )
  const accepting = useAcceptQueue({
    agent,
    network: networkKey(network),
    isPipeline: (id) => network.pipelines.some((p) => p.id === id),
    change,
    report,
    queue: toAccept,
    setQueue: setToAccept,
  })
  const cards: AgentCardsValue = {
    accept: accepting.accept,
    accepting: accepting.stateOf,
    outcome: (id) => outcomesIn(agent.turns).get(id),
    search: (id) =>
      searchesIn(agent.turns, agent.working, agent.liveSteps).get(id),
    report: async (id, state, detail) => report(id, state, detail),
    start: agent.busy
      ? null
      : (id: string, change?: SearchChange) =>
          new Promise<boolean>((resolve) => {
            let refused = false
            void Promise.resolve(
              agent.ask(
                {
                  words: "Search",
                  about: [],
                  network: networkKey(network),
                  action: {
                    kind: "search",
                    offer: id,
                    ...(change ? { change } : {}),
                  },
                },
                () => {
                  refused = true
                  resolve(false)
                }
              )
            ).then(() => {
              if (!refused) resolve(true)
            })
          }),
    changed: (id) => changeOf(agent.turns, id),
    stop,
    ask: agent.busy ? null : (question: Question) => void agent.ask(question),
    draft: (words: string) => askAgent([], { words }),
    fresh: (viewId: string) =>
      arrived !== null &&
      (
        agent.turns.find((turn) => turn.id === arrived)?.answer?.statements ??
        []
      ).some((statement) => statement.view?.id === viewId),
  }
  const stopFromPage = useEffectEvent(stop)
  const chatRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!agent.working) return
    const onKey = (event: KeyboardEvent) => {
      const { target } = event
      if (event.key !== "Escape" || !(target instanceof Element)) return
      if (chatRef.current?.contains(target) || target.closest(OWN_ESCAPE))
        return
      // Heard first, as a tooltip keeps Esc to itself; acted on last, once the
      // map has said whether it closed something with it.
      setTimeout(() => {
        if (!escapesUsed.has(event)) stopFromPage()
      })
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [agent.working])
  // A card acts on the network it was asked about. While another is on screen
  // it is only read: nothing is searched, proposed, saved or asked again.
  const elsewhere = (turn: AgentTurn) => {
    const asked = turn.question.network
    return asked && asked !== networkKey(network) ? asked : null
  }
  const onlyRead: AgentCardsValue = {
    ...cards,
    accept: null,
    report: null,
    start: null,
    ask: null,
  }
  const title =
    saved?.name ?? agent.turns.find((turn) => !isPress(turn))?.question.words
  const empty = agent.turns.length === 0 && !agent.working
  return (
    <div
      ref={chatRef}
      className="flex min-h-0 flex-1 flex-col"
      // Esc with focus in the Agent stops what it is doing (WorkingLine).
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !agent.working) return
        // A menu of a card is drawn outside the chat; Esc there closes the menu.
        if (
          event.target instanceof Node &&
          !event.currentTarget.contains(event.target)
        )
          return
        event.preventDefault()
        stop()
      }}
    >
      <AgentHeader
        title={saved && agent.reading ? null : (title ?? "New chat")}
        onChats={saved?.onChats}
        onNewChat={
          empty
            ? undefined
            : (saved?.onNewChat ?? (() => setConfirmClear(true)))
        }
        onCollapse={onCollapse}
      />
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          ref={logRef}
          onScroll={onScroll}
          role="log"
          tabIndex={-1}
          aria-label="Conversation with the Agent"
          className="relative flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain px-3 pt-2 pb-3 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
          {long && (
            <DoneLine
              sentence={`Long chat: ${plural(agent.turns.length, "turn")}${
                agent.carried > 0
                  ? `, ${plural(agent.carried, "finding")} kept`
                  : ""
              }. A new chat starts again.`}
            />
          )}
          <PipelineOfSection value={pipelineOf}>
            <ProposeOutcomes value={outcomesOf(agent.turns, agent.working)}>
              <WaysTaken value={waysTakenIn(agent.turns)}>
                {agent.turns.map((turn, i) => (
                  <div
                    key={turn.id}
                    data-turn
                    className="flex flex-col gap-2.5 empty:hidden"
                  >
                    <AgentCards value={elsewhere(turn) ? onlyRead : cards}>
                      <ProposeFinding value={elsewhere(turn) ? null : propose}>
                        <Turn
                          turn={turn}
                          working={agent.working}
                          last={i === agent.turns.length - 1}
                          liveSteps={agent.liveSteps}
                          stop={stop}
                        />
                      </ProposeFinding>
                    </AgentCards>
                    {waitingIn([turn]).some((id) => waiting.includes(id)) &&
                      elsewhere(turn) && (
                        <DoneLine
                          sentence={`This was asked about ${wordsOf({ network: elsewhere(turn) ?? undefined }).name}. Switch to it to act on it.`}
                        />
                      )}
                  </div>
                ))}
              </WaysTaken>
            </ProposeOutcomes>
          </PipelineOfSection>
          {agent.turns.length === 0 &&
            (agent.reading ? (
              <SkeletonThread />
            ) : saved?.asked && !agent.working && !agent.error ? (
              <DoneLine sentence="The Agent no longer has what was said in this chat. You can go on in it." />
            ) : (
              <EmptyChat />
            ))}
          <Waits id={EDITING}>
            <StudioWaitingRows />
          </Waits>
        </div>
        {unseen && (
          <Button
            variant="outline"
            size="sm"
            onClick={showNewest}
            className="absolute bottom-2 left-1/2 -translate-x-1/2"
          >
            <Icon name="chevron-down" className="size-3.5" />
            New answer
          </Button>
        )}
      </div>
      {agent.error && (
        <div role="alert" className="shrink-0 px-3 py-2">
          <DoneLine sentence="The Agent could not answer. Send the question again to retry." />
        </div>
      )}
      {confirmClear && (
        <div className="shrink-0 px-3 pb-2">
          <WaitingRow
            title="Clear your chat and start a new one?"
            detail={`This deletes your messages and what cite found${
              agent.carried > 0 ? ` (${plural(agent.carried, "finding")})` : ""
            }. Nobody else's chat is touched, and nothing in the data changes.`}
            action="Clear chat"
            onAction={() => {
              setConfirmClear(false)
              onLeave?.(false)
              void agent.clear().then(() => {
                forgetOutcomes()
                onCleared?.()
              })
            }}
            refuse="Cancel"
            onRefuse={() => setConfirmClear(false)}
          />
        </div>
      )}
      {!agent.working && waiting.length > 0 && (
        <div className="shrink-0 px-3 py-2">
          <WaitingLine words={`${waiting.length} waiting for you`}>
            <DoneAction onClick={showWaiting}>
              {waiting.length > 1 ? "Show next" : "Show"}
            </DoneAction>
          </WaitingLine>
        </div>
      )}
      {composer(agent)}
    </div>
  )
}

interface ConversationProps {
  composer: (agent: Agent | null) => React.ReactNode
  /**
   * Another chat, or an empty one, is about to take this one's place: what is
   * in the message box, or waits to be sent, is put aside for it. `first`: no
   * chat was open yet.
   */
  onLeave?: (first: boolean) => void
  /** Closes the Agent panel, from its header. */
  onCollapse?: () => void
}

/** Nothing to show yet, or nothing that answers. */
function NoConversation({
  down,
  composer,
  onCollapse,
  ...head
}: Omit<ConversationProps, "onLeave"> & {
  /** Why there is none; without it, it is being opened. */
  down?: string
  /** Goes back to the list of chats, when they could be read. */
  onChats?: () => void
  onNewChat?: () => void
}) {
  return (
    <>
      <AgentHeader
        title={down ? "New chat" : null}
        onCollapse={onCollapse}
        {...head}
      />
      <div className="flex min-h-0 flex-1 flex-col px-3 pt-2 pb-3">
        {down ? (
          <DoneLine sentence={down} />
        ) : (
          <SkeletonThread label="Opening the conversation" />
        )}
      </div>
      {composer(null)}
    </>
  )
}

/**
 * Keeps what was typed while there was no conversation to type into: the box
 * is drawn anew as one arrives (`ready`), so its words are handed on before
 * the new box says it is empty.
 */
function useKeepTyped(onLeave: ConversationProps["onLeave"], ready: boolean) {
  const keep = useEffectEvent(() => onLeave?.(true))
  useLayoutEffect(() => {
    if (ready) keep()
  }, [ready])
}

/** The one chat of someone not signed in, kept by the Agent alone. */
function OneChat({ onLeave, ...props }: ConversationProps) {
  const [epoch, setEpoch] = useState(0)
  const thread = useSharedThread(epoch)
  useKeepTyped(onLeave, thread === "ready")
  if (thread !== "ready")
    return (
      <NoConversation
        {...props}
        down={
          thread === "down"
            ? "The Agent service is not running. Start it with uv run python serve.py in studio/agent."
            : undefined
        }
      />
    )
  return (
    <Conversation
      key={epoch}
      onCleared={() => setEpoch((e) => e + 1)}
      onLeave={onLeave}
      {...props}
    />
  )
}

/**
 * A signed-in person's chats: one open, or the list of them over it. The open
 * one stays mounted under the list, so its answer, what is typed and where it
 * was scrolled to are kept.
 */
function SavedChats({ onLeave, ...props }: ConversationProps) {
  const asked = useStudio((s) => s.agentAsked)
  // Something handed to the message box from elsewhere puts the list away.
  const [listedAt, setListedAt] = useState<number | null>(null)
  const listing = listedAt === asked
  const chats = useChats((first, deleted) => {
    onLeave?.(first)
    setListedAt((at) =>
      deleted && at !== null ? useStudio.getState().agentAsked : null
    )
  })
  const [unread, setUnread] = useState(false)
  const { current } = chats
  const conversation = useRef<HTMLDivElement>(null)
  const close = () => {
    setListedAt(null)
    requestAnimationFrame(() => conversation.current?.focus())
  }
  const list = () => setListedAt(asked)
  const start = async () => {
    if (!(await chats.start()))
      toastFailed("Couldn't start a new chat", "The Agent did not answer.")
  }
  const open = async (id: number) => {
    if (id === current?.id) return close()
    if (!(await chats.open(id)))
      toastFailed(
        "Couldn't open the chat",
        "It may be gone, or the Agent did not answer."
      )
  }
  const remove = async (id: number) => {
    const thread = chats.chats?.find((chat) => chat.id === id)?.threadId
    const removed = await chats.remove(id)
    if (removed && thread) forgetOutcomes(thread)
    return removed
  }
  const listed = chats.chats?.find((chat) => chat.id === current?.id)
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={conversation}
        tabIndex={-1}
        inert={listing}
        className="flex min-h-0 flex-1 flex-col outline-none"
      >
        {current ? (
          <Conversation
            key={current.id}
            saved={{
              threadId: current.threadId,
              name: listed?.title ?? undefined,
              asked: listed !== undefined,
              ending: chats.deleting === current.id,
              stop: () => stopChat(current.id),
              onNewChat: () => void start(),
              onChats: list,
            }}
            {...props}
          />
        ) : !chats.down ? (
          <NoConversation {...props} />
        ) : chats.chats === null ? (
          <NoConversation
            {...props}
            down="Your chats could not be opened. Reload Studio to try again."
          />
        ) : (
          <NoConversation
            {...props}
            onChats={list}
            onNewChat={() => void start()}
            down="The chat could not be opened. Open another from Chats, or start a new one."
          />
        )}
      </div>
      {listing && (
        <div className="absolute inset-0 flex flex-col bg-sidebar">
          <AgentHeader
            onNewChat={() => void start()}
            onCollapse={props.onCollapse}
          />
          <ChatsList
            chats={chats.chats}
            failed={unread}
            onLook={() => void chats.refresh().then((read) => setUnread(!read))}
            onOpen={(id) => void open(id)}
            onRename={chats.rename}
            onDelete={remove}
            waitingIn={({ threadId }) =>
              readChat(threadId).then(
                (turns) => waitingIn(turns).length,
                () => null
              )
            }
          />
        </div>
      )}
    </div>
  )
}

/** A signed-in person's chats; the one shared chat when nobody is. */
export function AgentConversation(props: ConversationProps) {
  useKeepTyped(props.onLeave, true)
  return useSession()?.kind === "signed-in" ? (
    <SavedChats {...props} />
  ) : (
    <OneChat {...props} />
  )
}
