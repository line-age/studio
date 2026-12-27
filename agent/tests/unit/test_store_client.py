import datetime as dt
import json

import httpx
import pytest

from evals.world import BUILDERS, CITE_TOKEN, TRACER, WORLDS, FakeStore, load_world, render
from src.clients.store_client import ATTRIBUTE_KEYS, StoreClient, StoreError


@pytest.fixture
def small():
    return load_world("small")


def ids(listing):
    return {row.get("section_id") or row["properties"]["section_id"] for row in listing.rows}


def answering(response: httpx.Response) -> StoreClient:
    return StoreClient("http://store", transport=httpx.MockTransport(lambda request: response))


# The worlds


def test_world_files_are_exactly_what_the_generator_makes():
    on_disk = {p.stem for p in WORLDS.glob("*.json")}
    assert on_disk <= set(BUILDERS)
    for name in on_disk:
        assert (WORLDS / f"{name}.json").read_text() == render(name), (
            f"worlds/{name}.json was edited by hand or is stale: run `uv run python -m evals.world`"
        )


def test_a_world_nobody_made_cannot_be_loaded():
    with pytest.raises(KeyError):
        load_world("copied-from-somewhere")


def test_the_wide_world_is_the_one_the_counts_were_written_against():
    wide = load_world("wide")
    client = FakeStore(wide).client()
    # Pinned: a change to the generator that moves these moves every count in the evals.
    assert len(wide["sections"]) == 400
    assert len(client.missing("owner").rows) == 284
    assert len(client.links(status="proposed").rows) == 15


def test_a_section_whose_pipeline_has_an_owner_is_not_missing_one(small):
    client = FakeStore(small).client()
    missing = {r["section_id"] for r in client.missing("owner").rows}
    owned_lines = {
        fid
        for fid, f in small["features"].items()
        if f["kind"] == "line"
        and any(c["attribute_key"] == "owner" and c["status"] == "accepted" for c in f["claims"])
    }
    in_owned = {
        r["properties"]["section_id"]
        for r in small["sections"]
        if r["properties"]["line_id"] in owned_lines
    }
    assert in_owned and not (missing & in_owned)


def test_stores_size_columns_are_not_read_the_claims_are():
    row = {
        "row_id": "a",
        "section_id": "a",
        "diameter": None,
        "diameter_unit": None,
        "diameter_conflict": True,
        "asserted_by_name": "Alex Example",
    }
    client = answering(
        httpx.Response(
            200,
            json={
                "type": "FeatureCollection",
                "features": [{"type": "Feature", "id": "a", "geometry": None, "properties": row}],
            },
        )
    )
    [kept] = client.sections().rows
    assert kept["properties"] == {"row_id": "a", "section_id": "a"}


def test_rows_are_derived_as_store_derives_them(small):
    rows = {r["id"]: r["properties"] for r in small["sections"]}
    code = small["codes"]

    assert code["r01"] not in rows and code["d13"] not in rows  # a removal, a merged trace
    # A proposed end shows on the row, and is not in the feature's own dates.
    assert rows[code["s08"]]["end_status"] == "proposed"
    assert rows[code["s08"]]["time_end"] == "1946-12-31"
    assert small["features"][code["s08"]]["dates"]["time_end"] is None
    # A confirmed end is the section's own.
    assert rows[code["s09"]]["end_status"] == "confirmed"
    assert small["features"][code["s09"]]["dates"]["time_end"] == "1951-12-31"
    # A source that dates the start after a map already shows the line: a conflict.
    assert rows[code["s11"]]["date_conflict"] is True
    # In a conflict store widens the start to the earliest any claim allows.
    assert rows[code["s11"]]["time_start"] == "1932-01-01"
    assert rows[code["s12"]]["existed_from"] is None
    # Store's size: a number in inches and its unit; blank, and flagged, when two disagree.
    assert (rows[code["s02"]]["diameter"], rows[code["s02"]]["diameter_unit"]) == (20, "in")
    assert rows[code["s02"]]["diameter_conflict"] is False
    assert (rows[code["s07"]]["diameter"], rows[code["s07"]]["diameter_conflict"]) == (None, True)
    assert rows[code["s06"]]["line_id"] == code["l01"]


def test_a_features_claims_come_ordered_by_attribute(small):
    keys = [c["attribute_key"] for c in small["features"][small["codes"]["s02"]]["claims"]]
    assert keys == sorted(keys)


# Names


def test_no_person_is_named_in_anything_the_client_returns(small):
    raw = json.dumps(small)
    assert "Alex Example" in raw and TRACER in raw  # the world holds both, as store does
    client = FakeStore(small).client()

    seen = json.dumps(
        [
            [client.feature(fid) for fid in small["features"]],
            client.sections().rows,
            client.missing("owner").rows,
            client.links().rows,
        ]
    )

    assert "Alex Example" not in seen
    assert TRACER not in seen  # not in an external key, not in a "traced in ..." locator
    assert "external_keys" not in seen
    assert "The passage is about another line." in raw  # a reviewer's own words
    assert '"note"' not in seen and "about another line" not in seen
    assert '"verdict": "reject"' in seen
    assert '"locator": "traced"' in seen


def test_a_tool_keeps_its_name_and_a_person_is_only_a_person(small):
    client = FakeStore(small).client()
    claims = [c for fid in small["features"] for c in client.feature(fid)["claims"]]
    named = {(c["asserted_by_kind"], c.get("asserted_by_name")) for c in claims}
    assert ("person", None) in named
    assert ("pipeline", "example-cite@0.1") in named
    assert not any(kind == "person" and name for kind, name in named)


def test_a_field_store_adds_later_does_not_reach_the_agent():
    feature = {
        "id": "00000000-0000-4000-8000-000000000001",
        "kind": "section",
        "owner_email": "someone@example.org",
        "claims": [{"id": "c", "asserted_by_kind": "person", "asserted_by_phone": "555"}],
        "links": [{"id": "l", "asserted_by_name": "Someone"}],
    }
    out = json.dumps(answering(httpx.Response(200, json=feature)).feature(feature["id"]))
    assert "example.org" not in out and "555" not in out and "Someone" not in out


# What store does not check, and this client does


def test_an_unknown_attribute_key_never_reaches_store(small):
    store = FakeStore(small)
    with pytest.raises(StoreError) as refused:
        store.client().missing("ownr")
    assert refused.value.kind == "bad_request"
    assert store.requests == []
    # Why it matters: store itself would answer with every section.
    assert len(store._missing(httpx.QueryParams({"attribute": "ownr"}), 1000)) == len(
        small["sections"]
    )


def test_missing_counts_a_merged_trace_and_the_pipeline(small):
    code, missing = small["codes"], ids(FakeStore(small).client().missing("owner"))
    assert code["s13"] not in missing  # the owner is on the trace merged into it
    assert code["s02"] not in missing
    assert code["s06"] not in missing  # its pipeline has an owner, which store counts
    assert {code[c] for c in ("s01", "s03", "s04")} <= missing  # candidate, rejected: no


def test_a_list_as_long_as_its_limit_is_flagged_as_cut(small):
    client = FakeStore(small).client()
    assert client.sections(limit=5).cut
    assert len(client.sections(limit=5).rows) == 5
    assert not client.sections().cut
    assert client.sections(limit=len(small["sections"])).cut  # exactly the limit: may be cut


@pytest.mark.parametrize("feature_id", ["../links", "../../me", "abc", "", "x?limit=5"])
def test_a_feature_id_that_is_not_a_uuid_never_reaches_store(small, feature_id):
    store = FakeStore(small)
    with pytest.raises(StoreError) as refused:
        store.client().feature(feature_id)
    assert refused.value.kind == "bad_request"
    assert store.requests == []


def test_bad_parameters_are_refused_before_store(small):
    store = FakeStore(small)
    client = store.client()
    for call in (
        lambda: client.links(status="accepted"),
        lambda: client.sections(limit=20_000),
        lambda: client.missing("owner", limit=0),
    ):
        with pytest.raises(StoreError) as refused:
            call()
        assert refused.value.kind == "bad_request"
    assert store.requests == []


# Reads


def test_sections_filter_by_area_and_date(small):
    client, code = FakeStore(small).client(), small["codes"]
    assert ids(client.sections(bbox=(-97.5, 34.5, -96.5, 35.5))) == {code["s01"]}
    in_1930 = ids(client.sections(at=dt.date(1930, 6, 1)))
    assert code["s08"] in in_1930 and code["s01"] not in in_1930
    # After the end a tool proposes, the row is no longer shown, as in store.
    assert code["s08"] not in ids(client.sections(at=dt.date(1949, 1, 1)))


def test_links_filter_by_status(small):
    client = FakeStore(small).client()
    assert {r["status"] for r in client.links(status="proposed").rows} == {"proposed"}
    assert len(client.links().rows) == len(small["links"])


# Failures


@pytest.mark.parametrize(
    ("fail", "kind"), [("unreachable", "unreachable"), ("refused", "refused"), ("error", "error")]
)
def test_failures_are_told_apart(small, fail, kind):
    with pytest.raises(StoreError) as failure:
        FakeStore(small, fail=fail).client().feature(small["codes"]["s01"])
    assert failure.value.kind == kind


def test_a_feature_that_is_gone_is_not_found(small):
    with pytest.raises(StoreError) as failure:
        FakeStore(small).client().feature("00000000-0000-4000-8000-000000000000")
    assert failure.value.kind == "not_found"


@pytest.mark.parametrize(
    "response",
    [
        httpx.Response(200, text="<html>a proxy's page</html>"),
        httpx.Response(200, json=["not", "a", "feature"]),
        httpx.Response(307, headers={"location": "http://elsewhere.invalid/"}),
        httpx.Response(204),
    ],
)
def test_an_answer_that_is_not_stores_is_an_error_not_a_crash(response):
    with pytest.raises(StoreError) as failure:
        answering(response).feature("00000000-0000-4000-8000-000000000000")
    assert failure.value.kind == "error"


def test_stores_reason_for_refusing_a_request_is_kept():
    client = answering(httpx.Response(422, json={"detail": "bbox must be minx,miny,maxx,maxy"}))
    with pytest.raises(StoreError) as refused:
        client.sections()
    assert refused.value.kind == "bad_request" and "bbox" in refused.value.detail


def test_the_fake_refuses_what_store_refuses(small):
    http = httpx.Client(
        base_url="http://store",
        transport=FakeStore(small),
    )
    for path in ("/sections?at=1930", "/links?status=accepted", "/sections?limit=20000"):
        assert http.get(path).status_code == 422, path
    assert http.get("/features/not-a-uuid").status_code == 422


# Read only


def test_nothing_but_a_get_can_leave_the_client(small):
    store = FakeStore(small)
    client = store.client()
    for method in ("POST", "PUT", "PATCH", "DELETE"):
        with pytest.raises(RuntimeError, match="only reads"):
            client._http.request(method, "/bundles", json={})
    assert store.requests == []


def test_the_proposal_token_is_not_in_a_repr_and_never_on_a_read(small):
    from src.config import Settings

    settings = Settings(model="m", store_url="http://store", cite_store_token=CITE_TOKEN)
    assert CITE_TOKEN not in repr(settings)
    seen = []

    def answer(request):
        seen.append(request.headers.get("authorization"))
        return httpx.Response(200, json={"id": small["codes"]["s01"], "claims": [], "links": []})

    StoreClient("http://store", transport=httpx.MockTransport(answer)).feature(
        small["codes"]["s01"]
    )
    assert seen == [None]


def test_attribute_keys_are_stores_registry():
    assert "status" in ATTRIBUTE_KEYS and "build_date" not in ATTRIBUTE_KEYS


@pytest.mark.parametrize(
    "url",
    [
        "http://store.example.org",
        "http://10.0.0.5:47110",
        "ftp://localhost",
        "store",
        "http://[2001:db8::1]:47110",
        "http://134744072",
        "http://0x08080808",
        "http://store.lineage.svc",
    ],
)
def test_the_token_is_not_sent_in_the_clear_to_another_machine(url, monkeypatch):
    monkeypatch.delenv("KUBERNETES_SERVICE_HOST", raising=False)
    with pytest.raises(StoreError, match="STORE_URL"):
        StoreClient(url)


@pytest.mark.parametrize(
    "url",
    [
        "http://store.lineage.svc",
        "http://store.lineage.svc:8080",
        "http://store.lineage.svc.cluster.local",
        "http://store.lineage.svc.cluster.local.",
    ],
)
def test_in_a_cluster_a_service_of_it_is_accepted(url, monkeypatch):
    monkeypatch.setenv("KUBERNETES_SERVICE_HOST", "10.96.0.1")
    StoreClient(url).close()


@pytest.mark.parametrize(
    "url",
    [
        "http://evil.svc",
        "http://.svc",
        "http://1.2.3.4.svc",
        "http://store.lineage.svc.example.org",
        "http://a.store.lineage.svc",
        "http://store.example.org",
    ],
)
def test_in_a_cluster_only_a_service_named_with_its_namespace_is_accepted(url, monkeypatch):
    monkeypatch.setenv("KUBERNETES_SERVICE_HOST", "10.96.0.1")
    with pytest.raises(StoreError, match="STORE_URL"):
        StoreClient(url)


@pytest.mark.parametrize(
    "url",
    [
        "http://localhost:47110",
        "http://127.0.0.1:47110",
        "http://[::1]:47110",
        "http://api:8000",
        "https://store.example.org",
    ],
)
def test_a_local_or_encrypted_store_address_is_accepted(url):
    StoreClient(url).close()


# The Agent's own read token.


def _seen_by_store(token: str) -> httpx.Request:
    seen: list[httpx.Request] = []

    def answer(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(200, json=[])

    StoreClient("http://store", transport=httpx.MockTransport(answer), token=token).links()
    return seen[0]


def test_the_agents_token_is_sent_to_store_as_a_bearer_header():
    assert _seen_by_store("lgt_invented").headers["authorization"] == "Bearer lgt_invented"


def test_with_no_token_no_header_is_sent():
    assert "authorization" not in _seen_by_store("").headers


def test_the_token_is_never_in_what_the_settings_print(monkeypatch):
    from src import config as settings

    monkeypatch.setenv("STORE_TOKEN", "lgt_invented")
    loaded = settings.load()
    assert loaded.store_token == "lgt_invented"
    assert "lgt_invented" not in repr(loaded)


def test_a_store_that_refuses_the_token_is_said_as_refused():
    refuse = httpx.MockTransport(lambda request: httpx.Response(401))
    with pytest.raises(StoreError) as error:
        StoreClient("http://store", transport=refuse, token="lgt_wrong").links()
    assert error.value.kind == "refused" and "lgt_wrong" not in str(error.value)
