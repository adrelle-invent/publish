from datetime import UTC, datetime

from cryptography.fernet import InvalidToken
from google.cloud.firestore_v1 import DocumentReference

from publish.accounts.flow import Connections
from publish.integrations.base import Message, ProviderError, UnknownOutcome
from publish.media.service import download
from publish.posts.repository import workspace
from publish.publishing.models import Publication
from publish.publishing.repository import finish, publications, reserve


def deliver(
    root: DocumentReference, config: Connections, item: Publication, message: Message
) -> None:
    credential = root.collection("social_credentials").document(item.account_id)
    data = credential.get(timeout=5).to_dict()
    account = (
        root.collection("social_accounts")
        .document(item.account_id)
        .get(timeout=5)
        .to_dict()
    )
    if not data or not account or account["status"] != "connected":
        raise ProviderError("revoked")
    token = config.vault.open(credential.path, data["ciphertext"])
    item.status = "publishing"
    root.collection("publications").document(item.id).update(
        {"status": "publishing", "updated_at": datetime.now(UTC)}, timeout=5
    )
    item.external_post_id = config.provider.publish(
        account["provider_account_id"], token, message
    )
    item.published_at = datetime.now(UTC)
    item.status = "published"


def publish_now(
    workspace_id: str, post_id: str, revision: int, config: Connections
) -> list[Publication]:
    root = workspace(workspace_id)
    post, claimed = reserve(
        root, post_id, revision, config.mode, config.provider.publishing_enabled
    )
    if not claimed:
        return publications(root, post)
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
            for item in claimed:
                item.status = "failed"
                item.error_code = "image_unavailable"
                item.error_message = "Could not read the image."
                finish(root, item)
            return claimed

    for item in claimed:
        try:
            deliver(root, config, item, message)
        except ProviderError as exc:
            item.status = "failed"
            item.error_code = exc.reason
            item.error_message = {
                "expired": "Reconnect this Page.",
                "revoked": "Reconnect this Page.",
                "rate_limited": "Facebook rate limit reached.",
                "insufficient_permissions": "Publishing permission required.",
            }.get(exc.reason, "Facebook declined the post.")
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
        finish(root, item)
    return claimed
