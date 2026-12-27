"""Build the real runtime context once, for scripts, evals and the Agent Server."""

from contextlib import contextmanager

from langchain.chat_models import init_chat_model

from src.cite import settings
from src.cite.schemas import Budget, CiteContext, JudgeVerdict
from src.cite.sources.corpus import CorpusSource
from src.cite.sources.web import WebSource


@contextmanager
def cite_session(
    *, offline: bool | None = None, budget: Budget | None = None, web_search: bool = True
):
    """Yield a CiteContext with real models and the web source.

    offline=True reads only the recorded documents (no network for the source; the
    models still need their API, and the model's own web search still runs). Corpus is
    not asked then. web_search=False leaves the model corpus's pages only.
    """
    offline = settings.offline() if offline is None else offline
    budget = budget or Budget()
    agent_name, judge_name = settings.agent_model_name(), settings.judge_model_name()
    # Retries live in middleware; sampling parameters are left to the provider default.
    agent_model = init_chat_model(agent_name, timeout=180, max_retries=0, max_tokens=16000)
    judge_model = init_chat_model(judge_name, timeout=120, max_retries=2, max_tokens=4000)
    source = WebSource(
        settings.load_sources(),
        settings.FIXTURE_WEB if offline else settings.WEB_CACHE,
        offline=offline,
        user_agent=settings.USER_AGENT,
    )
    address = None if offline else settings.corpus_url()
    yield CiteContext(
        agent_model=agent_model,
        # json_schema: structured output without forced tool choice.
        judge=judge_model.with_structured_output(JudgeVerdict, method="json_schema"),
        source=source,
        vocab=settings.load_vocab(),
        confidence=settings.load_confidence(),
        budget=budget,
        models={
            "agent": agent_name,
            "judge": judge_name,
            "source": "web (recorded documents)" if offline else "web",
        },
        corpus=CorpusSource(address) if address else None,
        web_search=web_search,
    )
