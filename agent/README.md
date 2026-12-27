# The Studio Agent

The service that answers [Lineage Studio](../README.md)'s chat: it reads
[store](https://github.com/line-age/store) and says only what it read.

## Overview

Every statement names the claim, citation or link it rests on, and where store has
nothing the answer is "Store does not say". It writes one thing only, on a person's
button: a finding they pressed Propose on, as a candidate claim. Built with LangChain's
agent loop (`create_agent`) inside a LangGraph graph, on Anthropic's Claude (Sonnet 5.5
by default), served by the LangGraph server. Deep Agents (planning, working files) is
not used yet.

## Features

- **Questions about what is attached:** sections, pipelines, claims and proposals.
- **What surrounds a section:** which printings show it, what ends it, its links, what
  it is drawn touching, and leads on where to look next, found by fixed rules.
- **Across the network:** what is nearby, the towns and states a line runs through and
  its length, several sections taken together, a pipeline as a whole, the network by a
  rule.
- **Follow-ups** on the last question, and what a word means.
- **A code check on every answer** before it is shown; a draft that fails goes back to
  the model once, then a fixed line.
- **A change asked for in words** comes back as a card that Studio makes on Approve.
- **Searching our sources with `cite`**, the search subagent in `src/cite`, waits for
  the person's Search; a finding reaches store only on Propose.

## Quick start

### Prerequisites

- Python 3.12 and [uv](https://docs.astral.sh/uv/).
- A store to read: a local one (`STORE_URL`), or the invented world for QA
  (`uv run python -m evals.serve_world`).
- An Anthropic API key, for anything but the offline tests.

### Install

```sh
cd agent
uv sync
uv run pytest -q              # offline: no key, no network, no model call
```

### Configuration

Copy `.env.example` to `.env` (git ignores it). No key or token has a default.

| Variable | What | Default |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | The model's key | none |
| `AGENT_MODEL` | The model | `anthropic:claude-sonnet-5-5` |
| `AGENT_OPENAI_API_KEY` | The key of the small model that says whether a message is about our app. Empty: it is not asked | none |
| `CLASSIFY_MODEL` | That model, one of OpenAI's decision models | `gpt-6-luna` |
| `STORE_URL` | Store, read with GET only | `http://localhost:47110` |
| `STORE_TOKEN` | A read token for store; empty sends none | empty |
| `STORE_CITE_TOKEN` | The one write: a pipeline token for `cite@<version>` | empty: Propose fails |
| `SEARCH` | `off`: no search can start | on |
| `CITE_CORPUS_URL` | Where our journals (corpus) answer. Empty: no search is offered | empty |
| `CITE_AGENT_MODEL`, `CITE_JUDGE_MODEL` | The search's two models | `anthropic:claude-sonnet-5-5` |
| `CITE_USER_AGENT` | Sent with every page the search fetches | `lineage-cite/0.1` |
| `AGENT_TRACING` | The only switch for tracing to LangSmith | `false` |
| `LANGSMITH_API_KEY`, `LANGSMITH_AGENT_ID`, `LANGSMITH_AGENT_ENVIRONMENT` | Where traces go | see `.env.example` |

### Running

```sh
uv run python serve.py        # the service on 127.0.0.1:47190
uv run python serve.py --qa   # on the invented world (.env.qa)
cd ../frontend && pnpm dev    # Studio, talking to it through its /agent path
```

Always start it with `serve.py`: it decides tracing before the server starts.

## Project structure

```txt
agent/
├── graph.py                 # what langgraph.json serves: the built graph
├── serve.py                 # starts the service, decides tracing
├── langgraph.json           # the graph, its env file, the allowed origin
├── src/
│   ├── agent/
│   │   ├── config.py        # settings from the environment, every limit
│   │   ├── state.py         # what the graph keeps in a thread
│   │   ├── deps.py          # store, model, loop, cite, writer: what the nodes share
│   │   ├── loop.py          # the model loop, built once
│   │   ├── graph.py         # build_graph: wiring only
│   │   ├── question.py      # the question a message carries
│   │   ├── prefetch.py      # store, with the attached things already fetched
│   │   ├── reply.py         # the reply and its steps
│   │   ├── nodes/           # start_turn, guardrails, generate_reply, cite, actions
│   │   └── generate/        # the steps of generate_reply: commands, prepare, ask_model, check, build
│   ├── middleware/          # what wraps the loop: limits, prompt caching
│   ├── tools/               # the model's tools, defined once; the question's context
│   ├── prompts/             # system, retry
│   ├── answer/              # schemas, render, prose, grounding
│   ├── worked_out/          # context, geometry, leads, pack, together, network, states, places
│   ├── flows/               # change_flow, cite_flow, cite_input, cite_result
│   ├── clients/             # store_client, store_writer, cite_service, value_rules
│   └── cite/                # the search engine, run in this process (its README)
├── contract/                # JSON Schemas shared with Studio, store and cite
├── data/                    # US places and states
├── evals/                   # cases, invented worlds, fakes, runs; cite/: the search's evals
└── tests/
    ├── unit/
    ├── evals/
    └── cite/                # the search engine's tests and recorded pages
```

## How it works

1. **start_turn** clears the last answer. A button on a card (Propose, Search, what came
   of a card, Start fresh) goes to its own node, with no model.
2. **guardrails** answers a typed message nothing can be read for with a fixed line: not
   a question, blank, too long, or no network store has. No store, no model.
3. **generate_reply** reads the question. Words code answers alone (a change to the data, a
   change to the screen) read only what they need; otherwise the attached things, their
   pipelines and the first three sections' context are read, at once, before the model
   starts.
4. **The model loop** drafts: it may call the tools (each read is its question's own,
   passed as the loop's context), and picks claims, worked-out facts and leads by handle
   (C1, W1, L1).
5. **render** writes the values from what was read; **the grounding check** passes the
   answer or sends it back once.
6. **finish** puts the checked answer and its steps on the reply. An answer that asks
   for a search gets a search card; `start_cite_search`, `follow_cite_search` and `report_cite_search` run it
   only after the person presses Search.
7. **The node a turn ends with** also records what code noticed and could not handle (a
   draft sent back, something not implemented, a search that found nothing) in the flags
   log and on its traced run, as codes and ids only. `uv run python -m src.agent.flags_report`
   counts them.

```mermaid
flowchart TD
    Q(["Studio: a question (words + attached ids)<br/>or an action (a button on a card)"]) --> start_turn

    start_turn["<b>start_turn</b><br/>clear the last answer"]
    start_turn -->|a question| guardrails["<b>guardrails</b><br/>a question? words? not too long? a network store has?<br/>no store, no model"]
    guardrails -->|yes| generate_reply
    guardrails -->|no: its fixed line| finish
    start_turn -->|Propose on a finding| propose["<b>propose</b><br/>the one write: a candidate claim<br/>POST /bundles, cite's own token"]
    start_turn -->|Search on a search card| search["<b>search</b><br/>the request the thread kept, once"]
    start_turn -->|what came of a card| outcome["<b>outcome</b><br/>recorded in the thread<br/>no model, no write"]
    start_turn -->|Start fresh| fresh["<b>fresh_start</b><br/>the messages go<br/>what cite found stays"]
    search --> cite["<b>start_cite_search, follow_cite_search, report_cite_search</b><br/>cite in this process, followed step by step<br/>code writes every sentence about a finding"]
    cite --> F(["Studio: a card per finding<br/>Propose or Dismiss"])

    subgraph generate_reply["<b>generate_reply</b> node"]
        parse["read the question"]
        parse -->|a change asked in words| offer["<b>change_flow</b>, no model<br/>one change card, or a fixed line"]
        parse -->|over 200 things attached| fail
        parse --> attached
        attached["read what is attached and its pipelines, at once"] --> context

        context["<b>read_context</b> for up to three sections<br/>printings, end, links, drawn touching (50 m)<br/>leads by seven fixed rules · the section pack"]
        context -->|nothing attached is left in store| gone["fixed line:<br/>store no longer has that"]
        context --> loop

        subgraph loop["model loop (create_agent), effort low"]
            model["model<br/>claude-sonnet-5-5"]
            tool["read_feature · read_context · find_nearby<br/>sections_together · line_sections<br/>find_sections · find_lines<br/>claims C1, worked out W1, leads L1"]
            model -->|tool call| tool
            tool --> model
        end

        loop -->|store unreachable or refused| fail
        loop -->|draft: picks by handle, slots| render

        render["<b>render</b><br/>code writes one-claim facts, worked-out facts and leads<br/>fills slots from what was read; each claim carries its source"]
        render --> check

        check{"<b>grounding check</b><br/>own words: no number, quote, id, name, connected, built<br/>every claim used, proposals said as such<br/>a neighbour's claim never as this section's"}
        check -->|problems, first time| retry["send the problems back<br/>to the model once"]
        retry --> loop
        check -->|problems again| fail["fixed line:<br/>could not answer"]
    end

    check -->|passes| finish
    gone --> finish
    fail --> finish
    offer --> finish
    finish["<b>finish</b><br/>checked answer and steps on the reply<br/>id answer-&lt;question id&gt;<br/>asks for a search: a search card,<br/>nothing runs, nothing is spent"] --> A(["Studio: steps above, statements with sources and links,<br/>worked out and leads marked"])

    store[("store<br/>GET only")] -.- attached
    store -.- tool
    propose -.->|the only POST| store
```


### What an answer is made of

What it is and why: the controlplane's
[components.md, The Agent service](https://github.com/line-age/controlplane/blob/main/components.md#the-agent-service).
How each kind of statement is shown in an answer:

| Kind | Comes from | Shown as |
| --- | --- | --- |
| Claim | store, accepted | the value in a sentence, its source beside it |
| Proposal | store, candidate | "A tool (or a person) proposed ...; nobody has decided", its source beside it |
| Worked out | code, from the maps, the links or the traced lines | marked "Inferred" (hover says what it means), with what it rests on |
| Lead | code, by fixed rules over the above; the model only picks it | marked "Lead, not in store", with what it rests on; never written to store |
| Unknown | store holds nothing | "Store does not say" |

A section drawn touching another is a clue, not a fact: two traced lines meeting on a map
do not prove the pipes joined. The same pack of context is kept whole as `cite`'s brief
(`contract/section-pack.schema.json`, golden example in `contract/examples/`).

## Deployment

The LangGraph server owns what is not the graph: threads and their checkpoints, runs,
streaming, and (later) sign-in. `langgraph dev` is a development server: right beside a
local store, not for a hosted deployment. The service has no sign-in, so keep its port on
`127.0.0.1`; `langgraph.json` allows no other web origin. The `Dockerfile` serves it for
a local stack. Tracing to LangSmith is off unless `AGENT_TRACING=true`; a trace holds
what the Agent read from store.

In a cluster it runs from the same image, set by the pod's environment alone (no `.env`),
with the [studio-agent chart](https://github.com/line-age/deploy/tree/main/charts/studio-agent):
one copy, `/app/.langgraph_api` on a volume that is kept, and no address of its own, so
only Studio's backend reaches it. It is still the development server there: it cannot run
as more than one copy, and a new version cuts off the answers in flight. Its image gets the
tag `deploy-<commit>` with the frontend's and the backend's, once all three exist.

## Evals and spend

Every behaviour is built eval first: [evals/README.md](evals/README.md). Anything that
calls the model costs money and is never run without asking first, with the questions,
model calls, model and price stated ([AGENTS.md](AGENTS.md)). The tests and a replayed
eval run cost nothing.

## Licence

No licence has been chosen yet.

Rules, and how Studio talks to it: [AGENTS.md](AGENTS.md).
