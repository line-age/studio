<div align="center">

# Lineage Studio

**The review app of [Lineage](https://github.com/line-age/controlplane).**<br>
Traced pipeline sections on a map, with the claims recorded about each one and the sources behind them.

<img alt="React 19" src="https://img.shields.io/badge/React-19-20232a?style=flat-square&logo=react&logoColor=white">
<img alt="TypeScript 6" src="https://img.shields.io/badge/TypeScript-6-3178c6?style=flat-square&logo=typescript&logoColor=white">
<img alt="Vite 8" src="https://img.shields.io/badge/Vite-8-646cff?style=flat-square&logo=vite&logoColor=white">
<img alt="Tailwind CSS 4" src="https://img.shields.io/badge/Tailwind_CSS-4-0f172a?style=flat-square&logo=tailwindcss&logoColor=white">
<img alt="shadcn/ui base-nova" src="https://img.shields.io/badge/shadcn%2Fui-base--nova-000000?style=flat-square&logo=shadcnui&logoColor=white">
<img alt="Mapbox GL JS 3" src="https://img.shields.io/badge/Mapbox_GL_JS-3-000000?style=flat-square&logo=mapbox&logoColor=white">

[What it is for](#what-studio-is-for) · [The Agent and Cite](#the-agent-and-cite) · [Run it](#run-it) · [Develop](#develop) · [Coding agents](#working-here-with-a-coding-agent) · [Not there yet](#not-there-yet)

<img src=".github/readme/demo.gif" alt="A walk through Studio on the invented sample: the whole traced network on the map, one pipeline chosen in the left list, its sections in the table, one section's claims in Details, its History, and the Agent's chat, which changes nothing until a person approves" width="100%">

<sub>On the invented sample network. Nothing in it is a real pipeline, company or source.</sub>

</div>

> [!NOTE]
> **Status: early.** One screen, on an invented sample or a local
> [store](https://github.com/line-age/store). On store's data a person signs in with
> GitHub.

## What Studio is for

Traced lines say nothing about who owned a pipeline, how wide it was or when it was
built. Studio is where a person adds those facts, each with the source that says so, or
leaves them Unknown. Machines propose; a person decides.

| Step        | What you do                                                   | Where                                  |
| ----------- | ------------------------------------------------------------- | -------------------------------------- |
| **Preview** | See the network, what is cited and what is Unknown            | Left list, map, table and its filters  |
| **Ask**     | Ask the Agent what is saved about a section or the network    | The Agent; Ask, with sections selected |
| **Cite**    | Open the sources behind any claim, and what changed when      | Details and History, on the right      |
| **Edit**    | Type a section's values, put it in a pipeline                 | A table cell, a row in Details         |
| **Approve** | Approve a change the Agent prepared, or start its search      | The Agent                              |
| **Propose** | Save what a search of our sources found, as a proposal        | The finding, in the Agent              |
| **Decide**  | Accept or reject a proposed claim, where its evidence is read | Details                                |

Help, in the top bar, runs a tour of the screen and explains each area and word.

```mermaid
flowchart LR
    subgraph record["The archival record"]
        maps["Map scans<br/>one per edition"]
        press["Trade journals<br/>and other sources"]
    end

    maps -->|traced by hand| backport["backport<br/>traces in as sections"]
    maps -.->|later| georef["georef<br/>scans served for review"]
    press --> corpus["corpus<br/>our journals, searched by phrase"]
    corpus -->|"the pages that name the line or its towns"| citeagent

    citeagent["<b>Cite agent</b><br/>searches our sources for one section"]

    backport --> store
    tools["tools<br/>proposed ends, cuts, pipelines"] --> store

    store[("store<br/>sections · claims · citations · links<br/>every change audited")]

    subgraph studio["Lineage Studio (this repo)"]
        direction TB
        app["frontend/<br/>map · list · claims · chat"]
        agent["agent/<br/>the Agent"]
        app <-->|chat| agent
    end

    store -->|read| app
    store -->|read| agent
    agent -->|"a section, its towns"| citeagent
    citeagent -->|findings| agent
    agent -->|"Propose: a candidate claim"| store
    app -->|"pipelines, typed values, approved cards"| store
    store --> release["release<br/>GeoPackage, GeoJSON"]

    georef -.-> app
```

Solid lines are built; dotted ones are planned. Components are described in
[controlplane](https://github.com/line-age/controlplane/blob/main/components.md).

## The Agent and Cite

**The Agent** (`agent/`) answers questions in the chat: about the sections and pipelines
you attach, what surrounds a section, several sections taken together, and the network
as a whole by a rule ("Which pipelines have no owner?"). It reads only store: every
sentence names the claim it rests on, and where store has nothing it says "Store does
not say". Code checks each answer before it is shown.

**The Cite agent** (`agent/src/cite`) finds what store does not know yet. When you ask the
Agent to look something up, it hands Cite the section and the towns along its line, or
the towns you name; it asks you only when none is near. Cite searches our own journals,
opens the pages that name the line or its towns and returns
findings: the page's own words, a link, and how sure it is from 0 to 1, with the checks
behind that number. A result that scores too low is shown as a lead and cannot be
proposed. Every search says how many passages matched and lists the pages, found or not.
With our journals not connected (`CITE_CORPUS_URL`), no search is offered.

Neither writes on its own. Everything that waits on a person waits in the chat:

| What waits      | When                                   | The press                                  |
| --------------- | -------------------------------------- | ------------------------------------------ |
| **Your change** | You ask for a change in words          | **Approve**: Studio makes it, as you       |
| **A search**    | You ask the Agent to look something up | **Search**: only then does Cite run        |
| **A finding**   | Cite found something                   | **Propose**: saved to store as a candidate |

Approve reads the data again first: a change whose sections moved since is out of date and
writes nothing. Not now on a search and Decline on a finding write and spend nothing.

A candidate counts only once a person accepts it.

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Unknown: traced, no source
    Unknown --> Candidate: Cite finds it, you press Propose
    Unknown --> Candidate: a tool proposes it
    Candidate --> Cited: a person accepts
    Candidate --> Unknown: a person rejects
    Unknown --> EnteredByHand: you type it
    EnteredByHand: Entered by hand
```

## Run it

| To see                        | You need                                              | Start with                               |
| ----------------------------- | ----------------------------------------------------- | ---------------------------------------- |
| Studio on the invented sample | Node 22, pnpm 10, a Mapbox public token               | [On the sample](#on-the-sample)          |
| Studio on your own store      | The same, and Docker                                  | [On a local store](#on-a-local-store)    |
| The Agent answering           | A local store, Python 3.12, uv, an Anthropic API key  | [With the Agent](#with-the-agent)        |
| Sign-in with GitHub           | A local store, Docker, a GitHub OAuth App of your own | [`backend/README.md`](backend/README.md) |

### On the sample

```sh
cd frontend
pnpm install
cp .env.example .env.local   # VITE_MAPBOX_TOKEN
pnpm dev
```

Without a token the app still runs; the map area says what is missing.

### On a local store

Start [store](https://github.com/line-age/store) with
`docker compose up -d --build` in its clone, then from this repo:

```sh
frontend/scripts/local-token.sh   # makes a token in that store, saved in frontend/.env.local
cd frontend && VITE_DATA_SOURCE=store VITE_AUTH=local pnpm dev
```

There is no sign-in: you are "Local developer", a person in that store, who reads and
decides. The token stays between the dev server and store; the browser never gets it.
Run the script again after deleting store's database.

### With sign-in

The [backend](backend) stands in front of Studio, signs a person in and
adds their token to every request to store; store decides who may sign in. To try it on
this machine you need a GitHub OAuth App of your own; [`backend/README.md`](backend/README.md)
says how, and `compose.backend.yaml` runs Studio behind it at <http://localhost:47191>.

### With the Agent

It answers on store's data only.

```sh
cd agent
cp .env.example .env   # ANTHROPIC_API_KEY, STORE_URL, STORE_TOKEN, STORE_CITE_TOKEN
uv sync && uv run python serve.py   # port 47190
```

`STORE_TOKEN` can be the one `frontend/scripts/local-token.sh` made. A search also needs our journals' address, `CITE_CORPUS_URL`: without it no search is offered.

> [!IMPORTANT]
> Every answer and every search spends on a paid model. The Agent's service has no
> sign-in of its own, so keep it and store on your own machine. With
> `AGENT_OPENAI_API_KEY` set, what you ask also goes to OpenAI, to tell whether it is
> about Studio; empty, it does not.

### In Docker

`docker compose --env-file frontend/.env.local up --build`, then
<http://localhost:8080>. For a local store, run
`frontend/scripts/local-token.sh` first and add `-f compose.yaml -f compose.store.yaml`.

Images for a deployment are `ghcr.io/line-age/studio-frontend`, `studio-backend` and
`studio-agent`; use one [release](https://github.com/line-age/studio/releases)'s version for
all three. [`RELEASING.md`](RELEASING.md) explains versions and the other tags. The
frontend's Mapbox token and network are set when its container starts
(`STUDIO_MAPBOX_TOKEN`, `STUDIO_STORE_NETWORK`).

Real data never goes into this repository. More in [`frontend/README.md`](frontend/README.md) and
[`agent/README.md`](agent/README.md).

## Develop

Three parts, built and checked apart. Run a part's whole check before you push; none of
them needs a key or calls a model.

| Part                    | What it is                                         | Built with              | Its whole check                |
| ----------------------- | -------------------------------------------------- | ----------------------- | ------------------------------ |
| [`frontend/`](frontend) | The app: map, list, table, claims, chat            | React, TypeScript, Vite | `pnpm check`                   |
| [`agent/`](agent)       | The Agent, with Cite inside it                     | Python, LangGraph       | `scripts/check`                |
| [`backend/`](backend)   | GitHub sign-in, and passing requests to the others | .NET 11                 | `dotnet test`, `dotnet format` |

Storybook is the reference for how Studio looks. `main` takes a change only through a pull
request whose checks pass.

## Working here with a coding agent

Start at [`AGENTS.md`](AGENTS.md): the rules every part shares, and where each part's own
are. The rules for one area sit beside its code, so read the nearest `AGENTS.md` before
changing it:

| Working on                | Read                                                                                     |
| ------------------------- | ---------------------------------------------------------------------------------------- |
| The app as a whole        | [`frontend/AGENTS.md`](frontend/AGENTS.md)                                               |
| The Studio screen         | [`frontend/src/screens/studio/AGENTS.md`](frontend/src/screens/studio/AGENTS.md)         |
| The map                   | [`frontend/src/screens/studio/map/AGENTS.md`](frontend/src/screens/studio/map/AGENTS.md) |
| Reading and writing store | [`frontend/src/data/AGENTS.md`](frontend/src/data/AGENTS.md)                             |
| The chat, on the screen   | [`frontend/docs/agent-chat.md`](frontend/docs/agent-chat.md)                             |
| The Agent and Cite        | [`agent/AGENTS.md`](agent/AGENTS.md)                                                     |
| Sign-in and the proxy     | [`backend/AGENTS.md`](backend/AGENTS.md)                                                 |

Skills for an agent are in `frontend/.agents/skills/` and `agent/.agents/skills/`. While
`pnpm storybook` runs, `.mcp.json` gives an agent the components, their props and their
stories.

## Not there yet

- Deciding a proposed pipeline, end or cut: the Agent's inbox is built and switched off
  for now, and deciding a cut is not built. A proposed claim is decided in Details.
- Typing a date on store's data; a source for a value typed by hand (it reads "Entered
  by hand").
- Comments on the map.
- The Agent on the sample, and in the Docker image.
- Saving changes on the sample (memory only).

## Licence

The code is under the [MIT licence](LICENSE).
