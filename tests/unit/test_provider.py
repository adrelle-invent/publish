import pytest

from publish.integrations.base import ConnectionProvider, Failure, ProviderError
from publish.integrations.facebook.mock import MockFacebook


def test_demo_pages() -> None:
    adapter: ConnectionProvider = MockFacebook()
    pages = adapter.discover("demo")
    assert [p.eligible for p in pages] == [True, True, False]
    assert "demo-page-token" not in repr(pages)
    adapter.validate(pages[0].id, pages[0].access_token.get_secret_value())


@pytest.mark.parametrize(
    "reason",
    [
        "denied",
        "expired",
        "revoked",
        "insufficient_permissions",
        "rate_limited",
        "unavailable",
    ],
)
def test_demo_failures(reason: Failure) -> None:
    with pytest.raises(ProviderError, match=reason):
        MockFacebook(reason).validate("1", "token")
