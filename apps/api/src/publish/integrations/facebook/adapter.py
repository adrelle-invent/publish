from pydantic import ValidationError

from publish.integrations.base import Grant, ProviderError
from publish.integrations.facebook.oauth import FacebookOAuth


class Facebook(FacebookOAuth):
    def discover(self, code: str) -> list[Grant]:
        token = self.exchange(code)
        params = {"fields": "id,name,tasks,access_token", "limit": "50"}
        pages: dict[str, Grant] = {}
        for _ in range(10):
            body = self.request("me/accounts", token=token, params=params)
            rows = body.get("data")
            if not isinstance(rows, list):
                raise ProviderError("invalid_response")
            for row in rows:
                try:
                    grant = Grant.model_validate(row)
                except ValidationError:
                    raise ProviderError("invalid_response") from None
                pages[grant.id] = grant
            if len(pages) > 100:
                raise ProviderError("too_many_pages")
            paging = body.get("paging", {})
            if not isinstance(paging, dict):
                raise ProviderError("invalid_response")
            if not paging.get("next"):
                return list(pages.values())
            # Follow only cursor values, never a provider-supplied URL.
            cursors = paging.get("cursors")
            after = cursors.get("after") if isinstance(cursors, dict) else None
            if not isinstance(after, str) or not after or after == params.get("after"):
                raise ProviderError("invalid_response")
            params["after"] = after
        raise ProviderError("too_many_pages")

    def validate(self, page_id: str, token: str) -> None:
        page = self.request("me", token=token, params={"fields": "id"})
        if page.get("id") != page_id:
            raise ProviderError("revoked")
