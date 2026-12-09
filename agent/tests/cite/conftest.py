import pytest

from tests.cite.support import fixture_source, offline


@pytest.fixture(autouse=True)
def _offline():
    with offline():
        yield


@pytest.fixture(scope="session")
def source():
    return fixture_source()
