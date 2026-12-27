"""Store over HTTP, read only. The one place the Agent talks to store.

Four things happen here and nowhere else, so neither the model nor a trace can get
around them:

- Only GET requests leave, with no token: store takes a request with none as the local
  person, so this client must never be able to write.
- What comes back is cut down to the fields listed below. People's names, and the fields
  known to carry them, are not on the list.
- Attribute keys are checked: store's `/missing` does not check them and answers a
  misspelt key with every section.
- A list as long as its limit is flagged as possibly cut off: store has no paging.
"""

import datetime as dt
import ipaddress
import os
import re
import uuid
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any, Protocol

import httpx
from pydantic import TypeAdapter, ValidationError

from src.clients.value_rules import RULES
from src.json_types import Json

# store's attribute registry. `/missing` accepts anything, so the check is ours.
ATTRIBUTE_KEYS = frozenset(RULES)
LINK_STATUSES = frozenset({"proposed", "confirmed", "rejected"})
MAX_LIMIT = 10_000

# What the Agent may see of each thing store returns. Anything not listed is dropped:
# `asserted_by_name` and `reviewer_name` name people, and `external_keys` hold the names
# of trace files, which can carry a tracer's name.
_FEATURE = ("id", "kind", "network", "label", "created_at", "dates")
_CLAIM = (
    "id",
    "attribute_key",
    "value_text",
    "value_num",
    "value_unit",
    "value_geom",
    "value_feature_id",
    "valid_edtf",
    "start_earliest",
    "start_latest",
    "end_earliest",
    "end_latest",
    "status",
    "request_id",
    "created_at",
    "asserted_by",
    "asserted_by_kind",
)
_CITATION = (
    "id",
    "claim_id",
    "role",
    "confidence",
    "locator",
    "quote",
    "url",
    "archive_url",
    "source_id",
    "source_kind",
    "source_title",
    "published_edtf",
    "as_of_edtf",
    "identifier",
)
# A review's `note` is a person's free text and can name people, so it is not kept: the
# verdict says a value was accepted, corrected or rejected, not why.
_REVIEW = ("id", "claim_id", "link_id", "verdict", "replaced_by_claim_id", "created_at")
_LINK = (
    "id",
    "from_feature_id",
    "to_feature_id",
    "relation",
    "status",
    "score",
    "asserted_by",
    "citation_id",
    "created_at",
)
_SECTION = (
    "row_id",
    "section_id",
    "label",
    "network",
    "existed_from",
    "existed_to",
    "time_start",
    "time_end",
    "end_status",
    "date_conflict",
    "line_id",
    "has_candidates",
)
# Only with `include=summary`: per attribute, the accepted claims with a citation (raw)
# and how many candidates wait. Kept as store gives them.
_SUMMARY = ("accepted", "candidates")
_MISSING = ("section_id", "label", "network")

# An importer writes "traced in <file name>" as a map citation's locator, and the file
# name can carry the tracer's name. The fact that it was traced is kept; the file is not.
_TRACE_LOCATOR = re.compile(r"^traced in\b.*", re.IGNORECASE | re.DOTALL)


class StoreError(Exception):
    """Why a read failed: unreachable, refused, not_found, bad_request or error."""

    def __init__(self, kind: str, detail: str = ""):
        super().__init__(f"{kind}: {detail}" if detail else kind)
        self.kind = kind
        self.detail = detail


@dataclass(frozen=True)
class Listing:
    rows: list[Json]
    # True when store returned as many rows as the limit: there may be more.
    cut: bool
    limit: int


_OBJECTS: TypeAdapter[list[Json]] = TypeAdapter(list[Json])
_OBJECT: TypeAdapter[Json] = TypeAdapter(Json)


def _objects(value: object) -> list[Json]:
    """A list of JSON objects as store sent it, checked once here so the code that reads
    it is typed; none at all is an empty list."""
    if value is None:
        return []
    try:
        return _OBJECTS.validate_python(value)
    except ValidationError as exc:
        raise StoreError("error", "store answered in a shape this client does not know") from exc


class StoreReads(Protocol):
    """What the tools and the worked-out facts read from store: StoreClient, or the
    Agent's Prefetched in front of one."""

    def feature(self, feature_id: str) -> Json: ...

    def sections(
        self,
        *,
        network: str | None = None,
        bbox: tuple[float, float, float, float] | None = None,
        at: dt.date | None = None,
        limit: int = ...,
        summary: bool = False,
    ) -> "Listing": ...

    def missing(
        self, attribute: str, *, network: str | None = None, limit: int = ...
    ) -> "Listing": ...

    def links(
        self, *, status: str | None = None, relation: str | None = None, limit: int = ...
    ) -> "Listing": ...


def objects_in(row: Mapping[str, object], key: str) -> list[Json]:
    """The objects `row` holds under `key`: a feature's claims or links, a claim's
    citations or reviews (checked as lists of objects when read, `_objects`), or a list
    the Agent itself keeps in JSON, as the thread's searches. Absent or None is none."""
    found: Any = row.get(key)
    return found or []


def as_object(value: object) -> Json | None:
    """`value` as a JSON object with text keys, or None when it is not one: for JSON a
    library or a provider hands over untyped (a stream chunk, a page's metadata)."""
    try:
        return _OBJECT.validate_python(value)
    except ValidationError:
        return None


def object_in(row: Mapping[str, object], key: str) -> Json:
    """The object `row` holds under `key`, as `objects_in` reads a list: what the thread
    keeps (its searches' state, an offer's fields) or store sent. Absent or None is {}."""
    found: Any = row.get(key)
    return found or {}


def _keep(row: Json, keys: tuple[str, ...]) -> Json:
    return {key: row[key] for key in keys if key in row}


def _citation(row: Json) -> Json:
    out = _keep(row, _CITATION)
    if isinstance(out.get("locator"), str):
        out["locator"] = _TRACE_LOCATOR.sub("traced", out["locator"])
    return out


def _claim(row: Json) -> Json:
    out = _keep(row, _CLAIM)
    # A tool keeps its name. A person is only "person".
    if row.get("asserted_by_kind") == "pipeline" and "asserted_by_name" in row:
        out["asserted_by_name"] = row["asserted_by_name"]
    out["citations"] = [_citation(c) for c in _objects(row.get("citations"))]
    out["reviews"] = [_keep(r, _REVIEW) for r in _objects(row.get("reviews"))]
    return out


def _feature(row: Json) -> Json:
    out = _keep(row, _FEATURE)
    out["claims"] = [_claim(c) for c in _objects(row.get("claims"))]
    out["links"] = [_keep(link, _LINK) for link in _objects(row.get("links"))]
    return out


def _section(row: Json) -> Json:
    properties: Json = row.get("properties") or {}
    return {
        "type": "Feature",
        "id": row.get("id"),
        "geometry": row.get("geometry"),
        "properties": _keep(properties, _SECTION)
        | {k: v for k, v in properties.items() if k in _SUMMARY},
    }


_CLUSTER_SERVICE = re.compile(
    r"[a-z0-9]([-a-z0-9]*[a-z0-9])?\.[a-z0-9]([-a-z0-9]*[a-z0-9])?\.svc(\.cluster\.local)?\.?"
)


def _on_this_machine(host: str) -> bool:
    if host == "localhost":
        return True
    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return False


def _is_a_number(host: str) -> bool:
    try:
        int(host, 0)
    except ValueError:
        return False
    return True


def _on_the_same_network(host: str) -> bool:
    return bool(host) and "." not in host and ":" not in host and not _is_a_number(host)


def _a_service_of_this_cluster(host: str) -> bool:
    return "KUBERNETES_SERVICE_HOST" in os.environ and bool(_CLUSTER_SERVICE.fullmatch(host))


def check_store_url(url: str) -> str:
    """The token travels in a header, so it goes in the clear only to this machine, to a
    service on the same Compose network (a host name with no dot) or, when it runs in a
    cluster, to a Service of that cluster named with its namespace (store.lineage.svc)."""
    parsed = httpx.URL(url)
    host = parsed.host or ""
    near = _on_this_machine(host) or _on_the_same_network(host) or _a_service_of_this_cluster(host)
    if parsed.scheme == "https" or (parsed.scheme == "http" and near):
        return url
    raise StoreError(
        "bad_request",
        "STORE_URL must be https, or http to this machine or to a Service of its own cluster",
    )


def _only_get(request: httpx.Request) -> None:
    if request.method != "GET":
        raise RuntimeError(f"the Agent only reads store: refused {request.method}")


class StoreClient:
    def __init__(
        self,
        base_url: str,
        *,
        transport: httpx.BaseTransport | None = None,
        timeout: float = 30.0,
        token: str = "",
    ):
        """`token`: the Agent's own read token, sent as a Bearer header to store and to
        nothing else (no redirect is followed, no proxy is used). Empty: no header, for
        a store that takes a request without one (development)."""
        self._http = httpx.Client(
            base_url=check_store_url(base_url),
            headers={"Authorization": f"Bearer {token}"} if token else None,
            transport=transport,
            timeout=timeout,
            follow_redirects=False,
            # Never send what store answers through a proxy picked up from the environment.
            trust_env=False,
            event_hooks={"request": [_only_get]},
        )

    def close(self) -> None:
        self._http.close()

    def _get(self, path: str, params: Json | None) -> object:
        params = {k: v for k, v in (params or {}).items() if v is not None}
        try:
            response = self._http.get(path, params=params)
        except (httpx.HTTPError, httpx.InvalidURL) as exc:
            raise StoreError("unreachable", type(exc).__name__) from exc
        status = response.status_code
        if status in (401, 403):
            raise StoreError("refused", str(status))
        if status == 404:
            raise StoreError("not_found", path)
        if status == 422:
            raise StoreError("bad_request", _detail(response))
        if status != 200:
            raise StoreError("error", str(status))
        try:
            body = response.json()
        except ValueError as exc:
            raise StoreError("error", "store did not answer with JSON") from exc
        return body

    def _get_object(self, path: str, params: Json | None) -> Json:
        found = as_object(self._get(path, params))
        if found is None:
            raise StoreError("error", "store answered in a shape this client does not know")
        return found

    def _get_list(self, path: str, params: Json | None) -> list[Json]:
        body = self._get(path, params)
        if body is None:
            raise StoreError("error", "store answered in a shape this client does not know")
        return _objects(body)

    def _limit(self, limit: int) -> int:
        if not 1 <= limit <= MAX_LIMIT:
            raise StoreError("bad_request", f"limit must be 1 to {MAX_LIMIT}")
        return limit

    def feature(self, feature_id: str) -> Json:
        """Everything store holds about one feature, without people's names."""
        try:
            feature_id = str(uuid.UUID(str(feature_id)))
        except ValueError as exc:
            raise StoreError("bad_request", "a feature id is a UUID") from exc
        return _feature(self._get_object(f"/features/{feature_id}", None))

    def tracers(self, feature_id: str) -> list[str]:
        """Who traced a section: the people who asserted its accepted route. The one read
        that returns people's names. Its caller puts them in a sentence code writes,
        after the answer is checked; they never reach the model or a log."""
        try:
            feature_id = str(uuid.UUID(str(feature_id)))
        except ValueError as exc:
            raise StoreError("bad_request", "a feature id is a UUID") from exc
        row = self._get_object(f"/features/{feature_id}", None)
        return list(
            dict.fromkeys(
                claim["asserted_by_name"]
                for claim in _objects(row.get("claims"))
                if claim.get("attribute_key") == "route"
                and claim.get("status") == "accepted"
                and claim.get("asserted_by_kind") == "person"
                and claim.get("asserted_by_name")
            )
        )

    def sections(
        self,
        *,
        network: str | None = None,
        bbox: tuple[float, float, float, float] | None = None,
        at: dt.date | None = None,
        limit: int = MAX_LIMIT,
        summary: bool = False,
    ) -> Listing:
        """Drawn sections as GeoJSON features (rows of the map, one or more per section).
        `summary`: each row also carries its accepted values and candidate counts per
        attribute, where store serves them; a store that does not leaves them out."""
        limit = self._limit(limit)
        params = {
            "include": "summary" if summary else None,
            "network": network,
            "bbox": ",".join(str(float(n)) for n in bbox) if bbox else None,
            "at": at.isoformat() if at else None,
            "limit": limit,
        }
        rows = _objects(self._get_object("/sections", params).get("features"))
        return Listing([_section(r) for r in rows], cut=len(rows) >= limit, limit=limit)

    def missing(
        self, attribute: str, *, network: str | None = None, limit: int = MAX_LIMIT
    ) -> Listing:
        """Drawn sections with no accepted claim for `attribute`.

        A section counts what it takes from a trace merged into it or the section it was
        split from, and for name, owner and operator what its pipeline holds.
        """
        if attribute not in ATTRIBUTE_KEYS:
            raise StoreError("bad_request", f"unknown attribute key {attribute!r}")
        limit = self._limit(limit)
        params = {"attribute": attribute, "network": network, "limit": limit}
        rows = self._get_list("/missing", params)
        return Listing([_keep(r, _MISSING) for r in rows], cut=len(rows) >= limit, limit=limit)

    def links(
        self, *, status: str | None = None, relation: str | None = None, limit: int = MAX_LIMIT
    ) -> Listing:
        if status is not None and status not in LINK_STATUSES:
            raise StoreError("bad_request", f"unknown link status {status!r}")
        limit = self._limit(limit)
        rows = self._get_list("/links", {"status": status, "relation": relation, "limit": limit})
        return Listing([_keep(r, _LINK) for r in rows], cut=len(rows) >= limit, limit=limit)


def _detail(response: httpx.Response) -> str:
    """Store's own words for a refused request, so the caller can correct itself."""
    try:
        return str(response.json().get("detail", ""))[:500]
    except (ValueError, AttributeError):
        return ""
