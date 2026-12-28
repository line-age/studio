# The Agent's chat in Studio

The rules for the chat's code: `panels/agent-*`, `widgets/`, `src/data/agent/` and
`src/data/question.ts`. Read before changing any of them. What goes with a question is in
`src/screens/studio/AGENTS.md`. The Agent speaks in done lines, waiting rows and one
working line: a change and a finding, called cards below, are drawn as a waiting row
(`components/waiting-row.tsx`). The service's own rules are in `agent/AGENTS.md`.
Paths are written as in `frontend/AGENTS.md`: `src/...` is from `frontend/`; a bare
`panels/`, `map/`, `table/` or `widgets/` is under `src/screens/studio/`.

- "@" or "#" at the start of a word offers what is here now (the selection, the last
  answer's sections, what Details shows), then pipelines and sections by name or code, from
  the network the browser holds: no request, no model (`panels/use-mentions.ts`,
  `components/mention-menu.tsx`). A pick stays in the words as a tag, "@Harlow trunk"
  (redesign file, `434:5812`). The box stays a plain textarea, so typing in any script,
  pasting and screen readers work as they do everywhere; the tag's pill is drawn behind its
  words (`components/composer.tsx`, `lib/tagged-text.ts`). The box has no example
  typeahead and no promise line, and keeps its soft filled look (the owner, 2026-12-13). An edit inside a tag makes it
  plain words; Backspace takes it off whole. The Agent is sent the name without its mark,
  and the thing first in `about`; where the tags stand goes beside the question, only for
  Studio to draw them again (`data/question-tags.ts`).
- What goes with a question is said by the card above the box and nowhere else
  (`panels/agent-context-card.tsx`, `components/context-card.tsx`): a line each for the
  selection, what was attached by hand and a claim handed over, and beside those each
  filter and the table's search. It stands only while something is selected, attached or
  handed over (or being picked), and goes once the question is sent (the owner,
  2026-12-28). Selecting changes the Selection line
  alone. A filter's cross keeps it from the next question; the filter stays on. Where the
  map is while nothing is attached, filters with nothing selected, how
  many sections are selected, what the left list chose, the grouping and the hidden
  pipelines still go as background, in words and counts, whatever the card says (`looking.ts`):
  "colour the selection red" needs them. Whether the card should say them too is the owner's.
- A sent message keeps its tags in its words and its other things as white pills above it
  (redesign file, `414:4590`; `components/reference-pill.tsx`), never green, which says
  cited. Past two rows the rest are counted, and "+6 more" opens them in place
  (`components/pill-stack.tsx`, `panels/agent-references.tsx`).
- The Agent's inbox (`panels/agent-inbox.tsx`, items in `panels/agent-inbox-item.tsx`),
  switched off (`INBOX_SHOWN` in `panels/inbox-shown.ts`; tests that decide a proposal
  turn it on). When shown, above the chat: "n proposals waiting", folded until opened, then each proposal on the
  chat's card (Figma section 36, board C `663:30129`): a purple dot, the title, which
  tool and how sure, what confirming writes, then Confirm and Reject. A proposed
  pipeline "Confirm all n" (or "Confirm m" when some sections are already in another
  pipeline, which the card says) and "Reject all"; a proposed end and a candidate claim
  Confirm and Reject. A proposed cut is a line with Show on map. Past twenty, a line says how many more wait, with "Show n more". Read from
  the network, no model; a decided proposal leaves the list at once. A proposed claim
  is also decided in Details (2026-12-18, see the note at the top).
- What the Agent offers takes one of four shapes, by what the press does (Figma section
  36, `663:29079`; requirements `2026-12-06-agent-action-shapes`): a **card**
  (`components/decision-card.tsx`) writes or spends and waits for a person; a **line**
  (`components/found-set.tsx`) changes the view, opens something or brings a card; a
  **notice** (`panels/agent-notice.tsx`) offers nothing, and its one button tries again
  or brings a card; **answer text** never carries a button. Button words: a card's
  first Approve, Propose, Confirm or Search; its quiet second Decline (writes nothing),
  Reject (records a decision) or Not now; a running search Stop; a line's the verb and
  its object. A card may carry one quiet link that only changes the view. The controls
  on every message (Copy the answer, Ask again) take no shape. A new action takes a
  row here before it is built; if it fits no shape, the rule changes first, with the
  owner.

  | Action                                     | Shape       | Buttons                                               | Component           | Figma            |
  | ------------------------------------------ | ----------- | ----------------------------------------------------- | ------------------- | ---------------- |
  | A change: add, make, move, remove          | Card        | Approve · Decline                                     | `agent-change-card` | 28 A `532:23604` |
  | Your typed edit                            | Card        | Approve · Decline                                     | `agent-change-card` | 28 A `532:23604` |
  | A search, before it runs and running       | Card        | Search · Not now; Stop                                | `agent-search-card` | 29 A `543:24166` |
  | What a search found                        | Card        | Accept · Decline, on the search card                  | `found-facts`       | `693:7530`       |
  | A finding outside a search                 | Card        | Propose · Decline                                     | `agent-finding`     | 29 B `544:24064` |
  | A proposal from a tool, in the inbox (off) | Card        | Confirm · Reject (Confirm all n · Reject all)         | `agent-inbox-item`  | 36 C `663:30129` |
  | A link inside a card                       | Card's link | Show on map · Open page · Change towns                | `DecisionCardLink`  | 28 A `532:23604` |
  | A proposed cut, in the inbox (off)         | Line        | Show on map                                           | `agent-inbox-item`  | 36 C `663:30129` |
  | Select, filter, colour, move the map       | Line        | Select these n · Show them · Undo                     | `agent-found-set`   | 33 A `615:25832` |
  | Open a thing: a fact's sources, a section  | Line        | Open the sources · Show S-0016                        | `agent-found-set`   | 33 A `615:25832` |
  | A next step; a pipeline lead               | Line        | Search our sources for the owner · Add to Harlow main | `agent-next-step`   | 34 A `640:27698` |
  | The Edit form filled in                    | Line        | Open the Edit window                                  | `agent-edit-offer`  | 36 B `663:29829` |
  | More proposals waiting (inbox, off)        | Line        | Show n more                                           | `agent-inbox`       | 36 C `663:30129` |
  | Cannot, failed, stopped, refused           | Notice      | Try again · Ask again, or one that brings a card      | `agent-notice`      | 28 C `533:23650` |
  | Everything else the Agent says             | Answer text | none                                                  | `agent-statement`   | 28 C `533:23650` |

- The Agent's cards (2026-11-23, Figma sections 28 and 29; plan `2026-11-23-001`). Every
  thing in the chat that waits on a press is one `components/decision-card.tsx` (a dot for
  whose it is: blue the person's, purple the Agent's or a tool's, grey closed; the title;
  who and what the press does; a grey block of what will be written; an outcome line with
  its word; the buttons), at most 560 wide. A change asked in words (`change_offer`) is
  `panels/agent-change-card.tsx`: Approve reads the data again (`readAgain` on the
  data provider, which hands back what it read; a failed read writes nothing), checks the
  card's basis against that read (`data/agent/change-offer.ts`, `staleness`: a section
  that moved since makes it out of date and nothing is sent), then makes it through the
  menu's own writes built from that read (`writeFor`: `change()` or the Edit window's
  save) with the offer's id as the action's key, so a second press or a second tab writes
  once. Outcomes go through `panels/use-outcome-queue.ts`: held while the Agent works,
  sent one at a time, kept when refused. A search (`search_offer`) is
  `panels/agent-search-card.tsx`: only Search spends; Not now and Change towns (words in
  the box) do not. The card is the one place to watch a search (Figma
  redesign file, `132:433`), and it looks in our journals only. Before: what it is given
  (years, towns, pipeline, each with where it came from). While it
  runs: how many passages matched and pages were listed, then cite's latest lines. Once
  it ends, first what it found (the owner, 2026-12-28; `693:7530`): a line per fact and
  value with its pages as links, a tick, and one Accept (`panels/use-found.tsx`,
  `widgets/citation/found-facts.tsx`). Accept saves each ticked fact with its source and
  accepts it as the person's decision, one after another (`panels/use-accept-queue.ts`);
  of values that disagree only the surest starts ticked. A lead has no tick and says why.
  Decline is recorded in the thread and writes nothing. Then
  (`widgets/citation/journal-pages.tsx`): passages, pages listed, pages opened,
  and the pages folded, each with its best words (what matched in bold, at the places the
  search gave), the rest of its words folded, and a link; then every question the search
  put to our journals, code's first and the Agent's after, each with the passages it
  matched (`widgets/citation/journal-queries.tsx`, Figma `623:1270`), and "weak leads"
  in the counts when only a town alone found the pages. A search that found nothing
  says whether no page mentions the section, pages do and none gave the fact, or none of
  them was opened; one that could not finish says so, never "not found". Those steps are never
  shown under the card (`shownOfSearch`), and the Agent's steps above an answer say
  only that the search's steps are on its card. What came of a card is sent back as the action `outcome` and read from
  the thread (`panels/agent-cards.ts`): the same for everyone and after a reload. A press
  is drawn on its card, never as a message. Fixed lines are `panels/agent-notice.tsx`. The
  empty chat says "nothing is changed until you approve it" (`panels/empty-chat.tsx`); the empty message box says
  "Ask anything, @ for a section" (`panels/agent-placeholder.ts`). Stories for the cards run inside `test/studio-story.tsx`'s
  `inStudio` decorator on the invented test network; the grey block's colours are under
  AA on muted (a token question for the owner, marked `a11y: todo`).
- Widgets show any data (the owner, 2026-12-15: "model designs, code fills"): the Agent
  picks the block, the grouping, the columns and the title, and code fills every value.
  No widget is built for one question or one fact.
- The Agent sets the view (2026-12-06, Figma section 33, `615:25827`; plan
  `2026-12-06-004`; phase 1: the selection and the map). An answer may carry a change
  to the view (`view_change`, `data/agent/answer.ts`): never to the data. It is one
  `components/found-set.tsx` (a line, a second line, up to three stock buttons;
  current, past, undone), made by `panels/agent-found-set.tsx`. Told to ("select",
  "also add", "of these, only", "drop", "zoom to"): made once, when its answer arrives
  in this visit (`fresh` on the cards' context), never for an answer the thread
  already held and never while a window is open (then it waits for a press). Asked:
  "Select these n" under the answer, and nothing moves until it is pressed; pointing
  at the button lights the lines (`pointedIds`). The Agent sends the set a rule found
  across the network and the rule in its code's words; Studio selects only what the
  screen shows (the switch and the filters), counts the rest and offers "Show them",
  which clears only what hides them. A press on a widget (a bar, a row, Select n) takes
  all of its sections: the left list goes to All sections when it left some out, and only
  the filters still hold. Every count and sentence a person reads is made
  in `screens/studio/view-change.ts` (pure), never taken from the Agent. The store
  keeps the view before the change (`chatView`) for the answer's Undo, which puts
  back the selection, the switch, the filters and the map; it is offered until the
  person changes the selection, and does not survive a reload. A chat-made selection
  shows its rule on the map's bar and is not attached to the next question. What was
  made is recorded in the thread as the action `outcome` (`done`, `undone`) with the
  line as its detail, so it reads the same after a reload, as past. With a question
  Studio tells the Agent what the screen shows (`screens/studio/looking.ts`: how many
  are selected and by which rule, the switch, the filters as their chips word them,
  the search), in counts and words, never a section's id or a tracer's name.
  Filtering from the chat (phase 2, R46 to R50): "filter" and "show only" set the
  Filters panel and the switch and never the selection; "clear the filters" turns
  every filter off and leaves the switch. The Agent sends each part of its rule as a
  filter from a closed list (`settings`), or as none. Studio sets them only when every
  part has a filter and those filters, alone, leave exactly the sections the rule
  found (`filtersRefused` in `view-change.ts`): where they differ, nothing is set, the
  line says so and the found set is offered to select. The person's own filters stay;
  a filter paused on Pipelines moves the switch to All. What was set is the filter
  widget while it stands (`panels/agent-filter-widget.tsx`, Figma `121:246`): its
  conditions as sentences (`chat-conditions.ts`, read from the screen's own filters,
  never a copy), each removed with its ×; "+ Add a condition" and "Open in Filters"
  open the filter (`filtersOpen`); "n of total" in the head, a share bar and "n
  sections · km as drawn · all of these" (or what the person's own filters narrow);
  the first value row that leaves out sections whose value is Unknown gets a band
  saying how many, with a switch that keeps them (`keepsUnknown` on the row, `u` as
  the link's seventh part); Undo, and "Select n" for what shows. Every change goes
  through `chatView`, so Undo puts back the view from before the answer. The thread
  keeps the sentence ("Filters set: ... n sections show."), shown as a line once the
  person changes the filters elsewhere. A selection the chat made
  offers "Filter to these" under the same check (`panels/agent-filter-set.tsx`), and so
  does a set the chat was only asked about, beside "Select these n".
  Colouring from the chat (R18, KTD9; `panels/agent-colour.tsx`): "colour the map by
  owner" or "colour the Alder pipeline red" sets `chatColour` in the store, for this
  person only, through `chatView` (Undo puts it back). It is kept in this browser per network
  (`studio.chat-colour`) and comes back after a reload; its Undo does not. Every rule is in
  `chat-colours.ts`: up to six groups get the map's six line colours (Figma
  `121:105`; `PALETTE` in `map/pipeline-style.ts`, not tokens yet); past six, the
  five largest and the rest as one "n more owners" row in the sixth; Unknown keeps
  its own colour, last, its line dotted. A set is drawn in the
  colour asked for (the owner, 2026-12-14): red, green, orange, purple and yellow are
  the state tokens, and blue, slate and their shades are chart-2 to chart-5 (`TOKEN_OF`).
  It is never chart-1, the selection's blue. With no colour named, or a word with no
  token (teal, pink), it is purple, and for such a word a note says why. In the widget
  a set's dots are the map's six line colours (`SET_COLOURS`), the colour it is drawn
  in offered first when it is not one of them. A set may fade
  every other line. While it is on, the chat colour wins over a pipeline's own colour.
  A selected line keeps its colour, on a selection-blue band. A set may
  be a pipeline, sections by code or name ("section S-0142", "S-0142 and S-0150"), the
  attached sections or the selection. Off the map, a pipeline's circle in the left list
  takes the chat colour where one colour holds for all its sections
  (`pipelineColours`); sections have no colour mark anywhere off the map. Once made,
  the colouring is a live widget in the chat (C11b, Figma `121:105`): Colour by
  (`widgets/colour-by-widget.tsx`: a tab per fact, Owner, the size fact and First
  seen, each re-colouring at once with no model; the legend; "Label each line with
  its diameter", which puts the size along each line; Undo and Reset, the plain map)
  or Colour a set (`widgets/colour-set-widget.tsx`: the set, its colour dots, Fade,
  Undo and Select n). Their bodies are the contract's blocks, `widgets/blocks/legend-block.tsx`
  and `set-colour-block.tsx`, whose colours are any line colour (`LineColour` in
  `widget-spec.ts`, the Agent's `LineColour`). Every move is the same answer's `chatView`, so Undo goes back
  to the map before the answer; once the view moves on it is its line again. The
  legend (`LegendBlock`, each colour a line as the map draws it) shows in the widget
  and in the map key.
  Reading store from the chat (plan 003, C10a; Figma `122:140`): asked about a section
  as a whole, the Agent sends its card (`widgets/blocks/facts-block.tsx`: each fact with
  its sources at the row's end, Unknown as its word, the Cited, Proposed and Unknown
  count); asked for sections by a fact's value, a table (Section, Diameter, Length).
  `panels/agent-widget.tsx` makes their presses: Show on map moves the map, Select
  selects, Show all selects them all and opens the table, each through the chat's line
  with Undo (Undo leaves the table open); Search for a fact asks for the search card the
  Agent offered (`offer`), as a next step does, and spends nothing.
  Who changed one fact (Figma `128:429`, widget 1): a timeline
  (`widgets/blocks/timeline-block.tsx`), newest first, each change said in the
  reader's own day and time from its `at` ("Today 14:20", `dayAndTime` in
  `data/history.ts`), then what holds now; Show in History opens the section's
  History in the right panel, selects nothing and has no Undo. Changes across the
  network by day, week or month (widget 2) are not built: store's main has no read of
  claims by time.
  Looking from the chat (phase 3, R54 and R55; `panels/agent-look.tsx`): "what am I
  looking at?" is said back as the Agent was told it; "why can't I see S-0142?" names
  the switch and each filter that hides the section, as its chip reads, with "Show
  it", which clears only those (Undo after); "open S-0142", "open the sources for its
  owner", "open the pipeline", "open the filters" open what a click would, once, when
  the answer arrives, and never while a window is open. A thing named in words is
  found here by its code or its name (`lookedAt` in `view-change.ts`); nothing found
  says so. Opening has no Undo, and never opens a window that edits.
  Every widget follows the chat's width, not the window's (the owner, 2026-12-14):
  its frame (`widgets/widget.tsx`) is a named container, `@container/widget`, as
  wide as the chat up to 560 (`max-w-140`, the chat's cards' cap), and its blocks
  change with `@md/widget:` and `@lg/widget:` rules, never `md:`. Charts are drawn
  at their measured width (`widgets/use-width.ts`, a ResizeObserver; 320 where
  nothing measures): the area chart draws as wide as it shows and says a year only
  where 32 px of room is free (`labelled`); bars across grow longer and their names
  wider; upright bars spread across, and from 448 ten fit before the rest fold
  (`mostBars`); the donut's legend stands beside it; facts get a wider label column
  and the legend two columns. Each chart block has a Narrow and a Wide story
  (`test/widget-width.tsx`) whose play checks the drawn width.
  The working line (plan 003, C4; Figma `127:244`): while the Agent works the
  thread ends with one line in the Agent's purple, "esc to cancel" after it:
  Thinking ("Still thinking" from 8 s), Planning n steps, a tool's words and
  icon (`widgets/tool-words.ts`, the one place a tool is worded), Reading the
  result (only once it has lasted 400 ms), or the step's own words. The steps
  come from the graph's custom stream while the loop runs (`useChannelEffect`
  in `use-agent.ts`; the Agent's `src/agent/progress.py`), so the line follows
  each tool; they are not saved. More than one tool at once shows the plan
  above it, ticking off, and each tool that ended leaves its line (done, or
  failed with "Nothing was changed"). A question stopped before its answer
  reads "Stopped before an answer" with Go on (asks it again); what waits
  for a press is counted above the message box, still and with no Esc. Esc stops the
  Agent from anywhere on the screen but a field, an open menu or a dialog outside the
  chat; on the map it first closes what is in hand there (`map/AGENTS.md`): "2 waiting
  for you", Show next goes to each (`waitingIn` in `panels/agent-cards.ts`: every change,
  search and proposable finding in the thread not yet decided, a change that could not
  be saved among them, and a change started from a menu). It is hidden while the Agent works.
  Rules in `widgets/working-words.ts` and `panels/use-working-line.ts`.
  Where the chat stands (`panels/use-chat-scroll.ts`): a question just asked is brought
  into view; after that the chat follows only a person who is at its end, or where it
  last put them, and never past the start of the newest turn, so a long answer is read
  from its start. Anyone reading further up is not moved: "New answer" offers to go
  there. "Clear your chat?" and "The Agent could not answer" stand above the message
  box, never in the scrolled log.
  The Agent finds sections by a fact's value as the row shows it now (phase 4): its
  reading of "what holds now" is held equal to `src/data/facts.ts` by the cases in
  `agent/contract/fact-cases.json` (`facts.cases.test.ts`); change both together.
- Asking (`src/data/question.ts`): a question carries the words, each attached thing by
  kind and store id (or its section and attribute when the data has no id) and the
  network's key (`networkKey`: "gas", never its title, which the Agent
  would read store by); `buildQuestion` makes it, and nothing else leaves the
  screen. On store's data the Agent service (`studio/agent`) answers it through this
  app's `/agent` path (`src/data/agent/`, `panels/agent-conversation.tsx`): one thread
  per chat, with Stop, and shown again after a reload.
  A signed-in person has their own chats (`src/data/agent/chats.ts`, `use-chats.ts`;
  `backend/README.md` says how the list is kept; what was said is in the chat's thread). Chats in the header goes
  back to the list of them, which fills the panel (`panels/chats-list.tsx`; the owner,
  2026-12-27: no pop-up menu): under the day each was last asked, a press opens one, and
  its menu (the dots or a right click, as on a pipeline in the left list) holds Rename,
  in the row, and Delete, which asks in a small modal and says what still waits in it. The
  open chat stays mounted under the list. Studio opens on the last one open; New chat keeps the one it
  leaves, and there is no Clear chat. An answer goes on while another chat is open, and
  the list says "Working on an answer". A chat is named by its first question until
  renamed; an empty one is not listed. One whose thread the Agent lost says so and can be
  asked in again. Its cards act only while the network they were
  asked about is on screen, and what they have still to report is held per chat
  in this browser and goes when that chat is next open (`panels/use-outcome-queue.ts`). Stop
  ends whatever is being answered in the chat, whichever page asked. With nobody signed in there is the one shared
  thread, no list, and "Clear chat" (asks first: it clears the chat for everyone).
  A message sent while the Agent answers waits, with what was attached, and goes when
  it finishes (`panels/send-when-free.tsx`; one at a time, a second stays in the box;
  leaving the chat puts it in the next one's box). A key or token in the words is replaced before any question
  leaves the browser (`data/agent/secrets.ts`, `secret-patterns.json`). From 12 turns
  a quiet line suggests starting fresh; no colour, since the Agent reads no earlier turn.
  Only an answer the service checked is shown. Its contract is
  `agent/contract/`, whose examples the tests read. An answer is shown as Figma
  section 13 (`260:10851`) has it, each kind of thing in its own look
  (`panels/agent-steps.tsx`, `agent-statement.tsx`, `agent-sources.tsx`): what the
  Agent read is a chain of thought above it (open while it works, from the graph's
  `steps` state; folded after, "Read 4 things in store"); a section
  or pipeline the sentence names is a white pill at the height of the text
  (`components/inline-reference.tsx`; pointed at, its lines light on the map; pressed, it
  is selected, and the map moves only when it is out of view); a value from the data is
  strong, Unknown and proposed have their colours; what a line rests on is a small number
  right after it, never a pill, and the sources are listed under the answer (all up to
  four; from five, three and "2 more sources"). A number and its line in the list light
  together and open the source's quote card; a press opens the claim. The Agent's code
  says what is what and which source backs what (`lines`, `src/data/agent/answer-lines.ts`
  cuts an older answer's text itself); a value with no clear source has no number (redesign
  file, `442:5674`). A worked-out fact or a lead carries a grey prefix ("Inferred", with
  what it means on hover; "Lead, not in store") and is never shown as a claim. What cite found is on the search's card; outside a search it is a finding card (`panels/agent-finding.tsx`, Figma
  section 29 board B, without the page image: cite reads text only), on the DecisionCard
  like every card: the value as the title, the page's words, the source, How sure (cite's
  confidence from 0 to 1, as two decimals and never a percent (the owner, 2026-12-14;
  `confidenceWords`), and how many of its checks passed, then Passed and Missing), Goes
  to (an owner goes to the section's pipeline; "This section only" keeps it on the
  section), why it is in doubt, Open page, Propose and Decline. A lead (below cite's
  cut-off, or its reviewer not sure) is shown with its link and has no Propose. Propose sends the action `{kind: "propose", finding}` and is
  the only way a finding reaches store (as a candidate); Decline is recorded in the thread
  and writes nothing. An Unknown line and a lead naming a pipeline end with a next step
  (`panels/agent-next-step.tsx`, Figma section 34): stock buttons in the Agent's words, not a
  card. A pipeline lead is a block of its own, as board A draws it: "May be part of
  <pipeline>. A lead, not a fact.", why in grey (`note`), then Add and Show; the Agent
  words it, also when the model told the lead in its own sentence. Search and Add send the action `{kind: "way", offer}` and the Agent answers with
  the search card or the change card, drawn under the line with no message of the
  person's; Show selects the section, Set opens Edit on it. A pressed line keeps its
  words and loses its buttons (`waysTakenIn`). The search card's Network row says what
  cite is told the line carries (`line_type`). While cite searches, the search card follows it (cite's steps, Stop);
  after a proposal Studio reads store
  again (`reload` in `studio-data.tsx`). About several attached sections it is grouped under each; the rest
  are listed to open. A fixed line (a question back, a refusal, a failure) stands alone. On the sample nothing answers: a
  sent question stays in the thread (`sentQuestions`) with the line "The Agent cannot
  answer yet". Tests always run on the sample (`vite.config.ts`). An answer in the data is
  `statements`, each with the claims, sources or proposals it rests on (`refs`); a
  statement with none says store does not say. A reference opens what it names.
