# The Agent service, for a local stack or one copy in a cluster. `langgraph dev` is a
# development server with no sign-in: fine where only Studio's backend can reach it, not
# for an address of its own. Publish its port on the host as 127.0.0.1 only, or not at all
# and reach it through Studio's proxy.
# Pinned by digest. To move: `docker buildx imagetools inspect <image>:<tag>`.
FROM python:3.12-slim@sha256:5e2bdb1b0d542d5039cffb8181c65930093949194a65c365dfb1b0fe13a4fa5b

COPY --from=ghcr.io/astral-sh/uv:0.9.9@sha256:f6e3549ed287fee0ddde2460a2a74a2d74366f84b04aaa34c1f19fec40da8652 /uv /usr/local/bin/uv

# Tracing is decided by AGENT_TRACING alone (serve.py); off unless it is set to true.
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    AGENT_TRACING=false \
    LANGGRAPH_CLI_NO_ANALYTICS=1

RUN useradd --create-home --uid 10001 agent
WORKDIR /app
RUN chown agent:agent /app
USER agent

COPY --chown=agent:agent pyproject.toml uv.lock ./
COPY --chown=agent:agent packages ./packages
# Without the dev group: the checks and the eval tools are not part of the service.
RUN uv sync --frozen --no-dev --no-install-project

COPY --chown=agent:agent . .

# Threads are kept in /app/.langgraph_api. Mount a named volume there to keep them across
# containers, and remove that volume to delete them: on a real stack they hold store's data.
# The flags (src/agent/flags.py) are kept on the same volume, and go with it.
ENV AGENT_FLAGS_LOG=/app/.langgraph_api/flags.jsonl
RUN mkdir -p /app/.langgraph_api

EXPOSE 8000
CMD ["uv", "run", "--frozen", "--no-dev", "python", "serve.py", "--host", "0.0.0.0", "--port", "8000", "--no-reload"]
