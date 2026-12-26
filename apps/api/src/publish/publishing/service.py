from collections.abc import Callable
from datetime import UTC, datetime

from cryptography.fernet import InvalidToken
from google.cloud.firestore_v1 import DocumentReference

from publish.accounts.flow import Connections
from publish.atlas.telemetry import span
from publish.integrations.base import Message, ProviderError, UnknownOutcome
from publish.media.service import download
from publish.publishing.models import Publication


def deliver(
    root: DocumentReference,
    config: Connections,
    item: Publication,
    message: Message,
    permit: Callable[[str], bool],
) -> None:
    credential = root.collection("social_credentials").document(item.account_id)
    data = credential.get(timeout=5).to_dict()
    account = (
        root.collection("social_accounts")
        .document(item.account_id)
        .get(timeout=5)
        .to_dict()
    )
    if (
        not data
        or not account
        or account["status"] != "connected"
        or account["mode"] != item.mode
        or "create_content" not in account["capabilities"]
        or (item.mode == "live" and "publish" not in account["capabilities"])
    ):
        raise ProviderError("revoked")
    token = config.vault.open(credential.path, data["ciphertext"])
    if not permit(account["provider_account_id"]):
        raise ProviderError("rate_limited")
    item.status = "publishing"
    root.collection("publications").document(item.id).update(
        {"status": "publishing", "updated_at": datetime.now(UTC)}, timeout=5
    )
    with span("provider", provider="facebook"):
        item.external_post_id = config.provider.publish(
            account["provider_account_id"], token, message
        )
    item.published_at = datetime.now(UTC)
    item.status = "published"


def publish_target(
    root: DocumentReference,
    config: Connections,
    item: Publication,
    permit: Callable[[str], bool],
) -> int:
    post = item.content_snapshot
    message = Message(content=post.content.strip(), link=post.link_url)
    if post.media_ids:
        try:
            media = (
                root.collection("media")
                .document(post.media_ids[0])
                .get(timeout=5)
                .to_dict()
            )
            if not media:
                raise ValueError("Missing media")
            message.image = download(media)
            message.mime = media["content_type"]
        except Exception:  # noqa: BLE001 - no provider request has started
            item.status = "failed"
            item.error_code = "image_unavailable"
            item.error_message = "Could not read the image."
            return 0

    try:
        deliver(root, config, item, message, permit)
    except ProviderError as exc:
        item.status = "failed"
        item.error_code = exc.reason
        item.error_message = {
            "expired": "Reconnect this Page.",
            "revoked": "Reconnect this Page.",
            "rate_limited": "Facebook rate limit reached.",
            "insufficient_permissions": "Publishing permission required.",
        }.get(exc.reason, "Facebook declined the post.")
        return exc.retry_after
    except InvalidToken:
        item.status = "failed"
        item.error_code = "credential_unavailable"
        item.error_message = "Reconnect this Page."
    except UnknownOutcome:
        item.status = "unknown"
    except Exception:  # noqa: BLE001 - preserve uncertainty after dispatch
        item.status = "unknown" if item.status == "publishing" else "failed"
        item.error_code = "execution_error"
        item.error_message = "Could not prepare this publication."
    if item.status == "unknown":
        item.error_code = "unconfirmed"
        item.error_message = (
            "Check the Page before posting again. Facebook may have published it."
        )
    return 0
