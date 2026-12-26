import re
from urllib.parse import urlencode, urlsplit

import httpx

from publish.config import Settings
from publish.integrations.base import ProviderError


class FacebookOAuth:
    def __init__(self, settings: Settings, client: httpx.Client):
        uri = urlsplit(settings.FACEBOOK_REDIRECT_URI)
        if (
            not settings.FACEBOOK_APP_ID.isdigit()
            or not settings.FACEBOOK_APP_SECRET
            or uri.scheme != "https"
            or not uri.hostname
            or uri.username
            or uri.query
            or uri.fragment
            or uri.path != "/api/v1/oauth/facebook/callback"
            or not re.fullmatch(r"v[0-9]+\.[0-9]+", settings.FACEBOOK_API_VERSION)
        ):
            raise ValueError("Check Facebook app settings and HTTPS callback URL")
        self.client = client
        self.publishing_enabled = settings.FACEBOOK_PUBLISH_ENABLED
        self.version = settings.FACEBOOK_API_VERSION
        self.app_id = settings.FACEBOOK_APP_ID
        self.secret = settings.FACEBOOK_APP_SECRET
        self.redirect = settings.FACEBOOK_REDIRECT_URI

    def authorize(self, state: str) -> str:
        params = urlencode(
            {
                "client_id": self.app_id,
                "redirect_uri": self.redirect,
                "response_type": "code",
                "scope": "pages_show_list,pages_read_engagement"
                + (",pages_manage_posts" if self.publishing_enabled else ""),
                "state": state,
            }
        )
        return f"https://www.facebook.com/{self.version}/dialog/oauth?{params}"

    def request(
        self,
        path: str,
        *,
        form: dict[str, str] | None = None,
        token: str = "",
        params: dict[str, str] | None = None,
    ) -> dict:
        url = f"https://graph.facebook.com/{self.version}/{path}"
        try:
            response = self.client.request(
                "POST" if form else "GET",
                url,
                data=form,
                params=params,
                headers={"Authorization": f"Bearer {token}"} if token else {},
                follow_redirects=False,
                timeout=5,
            )
            if response.status_code == 429:
                raise ProviderError("rate_limited")
            if response.status_code >= 500:
                raise ProviderError("unavailable")
            data = response.json()
        except httpx.HTTPError:
            raise ProviderError("unavailable") from None
        except ValueError:
            raise ProviderError("invalid_response") from None
        if not isinstance(data, dict):
            raise ProviderError("invalid_response")
        if "error" in data or not response.is_success:
            error = data.get("error")
            if not isinstance(error, dict):
                raise ProviderError("invalid_response")
            code = error.get("code")
            if code == 190:
                raise ProviderError(
                    "expired" if error.get("error_subcode") == 463 else "revoked"
                )
            if code in (4, 17, 32, 613):
                raise ProviderError("rate_limited")
            if code in (10, 200):
                raise ProviderError("insufficient_permissions")
            if error.get("is_transient"):
                raise ProviderError("unavailable")
            raise ProviderError("denied" if form else "invalid_response")
        return data

    def exchange(self, code: str) -> str:
        def get_token(values: dict[str, str]) -> str:
            data = self.request(
                "oauth/access_token",
                form={
                    "client_id": self.app_id,
                    "client_secret": self.secret.get_secret_value(),
                    **values,
                },
            )
            token = data.get("access_token")
            if not isinstance(token, str) or not token:
                raise ProviderError("invalid_response")
            return token

        short = get_token({"code": code, "redirect_uri": self.redirect})
        return get_token(
            {"grant_type": "fb_exchange_token", "fb_exchange_token": short}
        )
