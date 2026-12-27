# How Studio talks to it (checked 2026-11-13)

Read before changing how Studio's client (`frontend/src/data/agent/`) and this service talk.

Measured with `@langchain/react` 1.2.14 `useStream` against `langgraph dev`
(`langgraph-api` 0.18) through a Vite proxy at `/agent`:

- **Address.** `useStream({ apiUrl: location.origin + "/agent", assistantId: "agent",
  threadId })`. The proxy strips `/agent` and adds nothing: the service takes no token.
- **One thread per chat.** Studio's backend keeps the list of each signed-in person's chats
  in its own database: a chat has an id of its own, and its `thread_id` names its thread
  (`backend/README.md`). The thread
  is the only copy of what was said. The backend makes and deletes the threads; its proxy lets a person read and stop only their own.
  With nobody signed in, Studio opens the shared one (`SHARED_THREAD_ID` in
  `frontend/src/data/agent/use-agent.ts`) with
  `threads.create({ threadId, ifExists: "do_nothing" })`. Opening a thread that does not
  exist is a 404, so it is made before the hook mounts.
- **A question.** The browser sends `run.start` to `/agent/threads/{id}/commands`. For a
  signed-in person the backend checks whose chat it is, notes the time and the first
  question's words as its title, then sends it on. The stream and the commands take `useStream`'s own `fetch`, not
  the client's: without it they lack `X-Studio` and the backend answers 403.
- **Several at once.** `serve.py` starts the server with ten jobs
  (`--n-jobs-per-worker`); with its default of one, a second chat's question waits for the
  first chat's answer (measured 2026-12-26: 4.7 s against 1.3 s). Searches still run one at a
  time: a second chat's shows "Waiting for another search to finish", then runs.
- **Streaming.** Events arrive through the Vite proxy as they are sent, not in one piece.
  nginx needs `proxy_buffering off` for the same.
- **Reload.** A reload during a run shows the run still going and then its result.
- **Where the answer is.** Each reply carries its checked answer in
  `additional_kwargs` (`answer`, `answers`: the question's message id, `steps`) and has the id
  `answer-<question id>`. `useStream`'s live `messages` lack `additional_kwargs` for a
  reply still arriving, and its `values.messages` are serialised LangChain objects, so
  Studio reads the thread's state again whenever a run ends (`src/data/agent/`).
- **Steps while it works.** `generate_reply` sends them on the custom stream
  (`get_stream_writer`), and Studio follows them with `useChannelEffect` on the root
  stream (`frontend/src/data/agent/use-agent.ts`). The server leaves that stream out unless
  `graph.py` asks for it (`stream_transformers`). `useChannel` and `useToolCalls` do not
  work through the `/agent` proxy: they open their own subscriptions, which got no events
  (checked 2026-11-14). A finished reply keeps its steps. A search's are in the graph's
  state (`steps`, read as `stream.values.steps`).
- **One run at a time.** `submit(..., { multitaskStrategy: "reject" })` throws in the
  browser that already has a run. A second browser's `run.start` waits until the
  first run ends, then runs (measured 2026-12-26); a plain `POST /threads/{id}/runs` gets a 409.
- **Stop.** `stop({ cancel: true })` cancels only a run the open page started since it opened
  the chat; in a chat reopened while it is answered it cancels nothing. So Studio first has
  the server end every run going on in the thread: the backend for a person's own chat
  (`POST /chats/<id>/stop`), `runs.list` and `runs.cancel` for the shared one. The run ends as
  `interrupted` and the question stays in the thread. Studio then ends the graph as `generate_reply`
  (`updateState`, `asNode`), which nothing follows; any node with a next step leaves the
  thread waiting, which reads as still running after a reload. The graph clears `answer` when it takes a question in and sets
  `answers` to the id of the question an answer belongs to, so show a turn only when
  `answers` names its question.
- **Clear chat** (nobody signed in). Stop, `threads.delete`, create again, remount the
  hook. A run that was going when the thread was deleted leaves nothing in the new one.
- **Kept on disk.** `langgraph dev` keeps threads in `.langgraph_api/`, written
  when it shuts down and from time to time while it runs. They survive a restart and,
  in a container, a new container on the same volume. A hard kill straight after a run
  can lose the last seconds. On a real stack these files hold store's data: they are
  ignored by git and deleted with the volume.
- **Old checkpoints are pruned on a deployment.** `langgraph.json` sets
  `checkpointer.ttl` to `keep_latest` after a day (1,440 minutes), swept hourly: a thread
  keeps its latest state and loses the older checkpoints, which nothing here reads (a
  search writes one per pass of `follow_cite_search`). Chats are never deleted. `langgraph dev`
  ignores it: its in-memory runtime does not sweep.
- **Container.** `--host 0.0.0.0 --no-reload`, a named volume on `/app/.langgraph_api`,
  the host port bound to `127.0.0.1`. The flags are kept on that volume too
  (`AGENT_FLAGS_LOG` in the Dockerfile). Removing the volume deletes the threads and
  the flags.
