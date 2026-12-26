"""Owner-reviewed Facebook receipts and signed notification ingestion."""

import hmac
import json
import re
from datetime import UTC, datetime
from uuid import UUID

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from publish.accounts.flow import Config
from publish.atlas import Atlas
from publish.atlas.recovery import review
from publish.integrations.base import ProviderError
from publish.integrations.facebook.adapter import Facebook
from publish.publishing.router import scoped
from publish.publishing.tasks import project, target
from publish.workspaces.dependencies import Owner

router = APIRouter()


class Decision(BaseModel):
    attempt: int = Field(gt=0)
    external_post_id: str | None = Field(None, pattern=r"^[0-9]{1,32}_[0-9]{1,32}$")


@router.post("/workspaces/{workspace_id}/jobs/{job_id}/review")
def decide(
    request: Request,
    workspace_id: str,
    job_id: UUID,
    body: Decision,
    owner: Owner,
    config: Config,
):
    job = scoped(request, workspace_id, job_id)
    atlas: Atlas = request.app.state.atlas
    root, item = target(job)
    if config.mode != item.mode or job.task != "facebook.publish":
        raise HTTPException(409, "Provider mismatch")
    confirmed = None
    if body.external_post_id:
        if job.status != "unknown" or not isinstance(config.provider, Facebook):
            raise HTTPException(409, "Only uncertain live outcomes can be confirmed")
        ref = root.collection("social_credentials").document(item.account_id)
        account = (
            root.collection("social_accounts")
            .document(item.account_id)
            .get(timeout=5)
            .to_dict()
        )
        data = ref.get(timeout=5).to_dict()
        if not account or not data or account["status"] != "connected":
            raise HTTPException(409, "Reconnect the Page")
        page = account["provider_account_id"]
        if not body.external_post_id.startswith(page + "_"):
            raise HTTPException(409, "Wrong Page")
        try:
            post = config.provider.request(
                body.external_post_id,
                token=config.vault.open(ref.path, data["ciphertext"]),
                params={"fields": "id,from,created_time,message"},
            )
            when = datetime.fromisoformat(post["created_time"])
            if (
                post.get("id") != body.external_post_id
                or post["from"]["id"] != page
                or not job.started_at
                or when.timestamp() < job.started_at.timestamp() - 60
                or not job.completed_at
                or when.timestamp() > job.completed_at.timestamp() + 60
                or (
                    item.content_snapshot.content.strip()
                    and post.get("message") != item.content_snapshot.content.strip()
                )
            ):
                raise ValueError
        except (ProviderError, ValueError, KeyError, TypeError):
            raise HTTPException(409, "Unable to verify Facebook post") from None
        confirmed = {
            "external_post_id": body.external_post_id,
            "published_at": when.astimezone(UTC).isoformat(),
            "error_code": None,
            "error_message": None,
        }
    if not review(atlas.connect, job_id, body.attempt, owner, confirmed):
        raise HTTPException(409, "Outcome changed or unsafe to replay")
    if confirmed:
        project(scoped(request, workspace_id, job_id))
    return {"status": "completed" if confirmed else "pending"}


@router.get("/webhooks/facebook", response_class=PlainTextResponse)
def challenge(request: Request):
    token = request.app.state.webhook_token
    q = request.query_params
    if (
        not token
        or q.get("hub.mode") != "subscribe"
        or not hmac.compare_digest(
            q.get("hub.verify_token", "").encode(), token.get_secret_value().encode()
        )
    ):
        raise HTTPException(403)
    return q.get("hub.challenge", "")


def record(atlas: Atlas, raw: bytes):
    try:
        body = json.loads(raw)
        with atlas.connect() as db:
            for entry in body["entry"]:
                page = str(entry["id"])
                for change in entry["changes"]:
                    value = change["value"]
                    post = str(value.get("post_id", ""))
                    if (
                        change["field"] != "feed"
                        or not re.fullmatch(r"[0-9]{1,32}_[0-9]{1,32}", post)
                        or not post.startswith(page + "_")
                    ):
                        continue
                    verb = value.get("verb")
                    if verb not in ("add", "edit", "remove"):
                        continue
                    db.execute(
                        """INSERT INTO facebook_notifications AS n VALUES (%s,%s,%s,%s)
                    ON CONFLICT(page,post) DO UPDATE SET observed=excluded.observed,action=excluded.action
                    WHERE n.observed<excluded.observed OR (n.observed=excluded.observed AND excluded.action='remove' AND n.action<>'remove')""",
                        (page, post, int(entry["time"]), verb),
                    )
    except (ValueError, KeyError, TypeError, AttributeError):
        raise HTTPException(400) from None


@router.post("/webhooks/facebook")
async def receive(request: Request):
    secret = request.app.state.webhook_secret
    if not secret:
        raise HTTPException(404)
    raw = bytearray()
    async for chunk in request.stream():
        if len(raw) + len(chunk) > 1048576:
            raise HTTPException(413)
        raw.extend(chunk)
    signature = (
        "sha256=" + hmac.digest(secret.get_secret_value().encode(), raw, "sha256").hex()
    )
    if not hmac.compare_digest(
        signature.encode(), request.headers.get("x-hub-signature-256", "").encode()
    ):
        raise HTTPException(403)
    await run_in_threadpool(record, request.app.state.atlas, bytes(raw))
    return {"accepted": True}
