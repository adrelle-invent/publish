import httpx

from publish.integrations.base import Message, ProviderError, UnknownOutcome


def send(
    client: httpx.Client, version: str, page_id: str, token: str, message: Message
) -> str:
    fields = {}
    if message.content:
        fields["message"] = message.content
    if message.link:
        fields["link"] = message.link
    edge = "feed"
    files = None
    if message.image:
        edge = "photos"
        files = {
            "source": (
                "post.png" if message.mime == "image/png" else "post.jpg",
                message.image,
                message.mime,
            )
        }
    try:
        response = client.post(
            f"https://graph.facebook.com/{version}/{page_id}/{edge}",
            headers={"Authorization": f"Bearer {token}"},
            data=fields,
            files=files,
            follow_redirects=False,
            timeout=8,
        )
        if response.status_code >= 500 or response.status_code == 408:
            raise UnknownOutcome
        if response.status_code == 429:
            hint = response.headers.get("retry-after", "")
            raise ProviderError(
                "rate_limited", int(hint) if hint.isdecimal() and len(hint) < 9 else 60
            )
        body = response.json()
    except (httpx.HTTPError, ValueError):
        raise UnknownOutcome from None
    if not isinstance(body, dict):
        raise UnknownOutcome
    error = body.get("error")
    if isinstance(error, dict):
        code = error.get("code")
        if code in (4, 17, 32, 613):
            raise ProviderError("rate_limited")
        if code == 190:
            raise ProviderError(
                "expired" if error.get("error_subcode") == 463 else "revoked"
            )
        if code in (10, 200):
            raise ProviderError("insufficient_permissions")
        if error.get("is_transient"):
            raise UnknownOutcome
        raise ProviderError("denied")
    identifier = body.get("post_id") if edge == "photos" else body.get("id")
    if not response.is_success or not isinstance(identifier, str) or not identifier:
        raise UnknownOutcome
    return identifier
