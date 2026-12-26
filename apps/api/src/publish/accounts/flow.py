import json
import re
import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal

from cryptography.fernet import InvalidToken
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from firebase_admin import firestore
from google.cloud.firestore_v1 import Client, Transaction, transactional

from publish.core.auth import CurrentIdentity
from publish.core.encryption import CredentialVault
from publish.integrations.base import ConnectionProvider, Grant, ProviderError
from publish.workspaces.router import owned_workspace

router = APIRouter()
PREFIX = "/workspaces/{workspace_id}/accounts"
COOKIE = "publish_facebook"
TTL = 600


@dataclass(frozen=True)
class Connections:
    mode: Literal["mock", "live"]
    provider: ConnectionProvider
    vault: CredentialVault


def connections(request: Request) -> Connections:
    config = request.app.state.connections
    if not config:
        raise HTTPException(503, "Facebook is disabled")
    return config


Config = Annotated[Connections, Depends(connections)]


def workspace_owner(identity: CurrentIdentity, workspace_id: str) -> str:
    owned_workspace(identity, workspace_id)
    return identity.uid


Owner = Annotated[str, Depends(workspace_owner)]


def browser(request: Request) -> tuple[str, str]:
    value = request.cookies.get(COOKIE, "")
    if not re.fullmatch(r"[\w-]{43}\.[\w-]{43}", value, re.ASCII):
        raise HTTPException(400, "Connection expired")
    state, binding = value.split(".")
    return state, binding


def read_flow(
    db: Client,
    request: Request,
    config: Connections,
    phase: str,
    tx: Transaction | None = None,
) -> dict:
    state, binding = browser(request)
    data = (
        db.collection("social_oauth")
        .document(state)
        .get(transaction=tx, timeout=5)
        .to_dict()
    )
    if (
        not data
        or data["phase"] != phase
        or data["mode"] != config.mode
        or data["expires_at"] <= datetime.now(UTC)
        or not secrets.compare_digest(binding, data["binding"])
    ):
        raise HTTPException(400, "Connection expired")
    return data


@router.post(PREFIX + "/facebook/connect")
def start(
    workspace_id: str, owner: Owner, config: Config, response: Response
) -> dict[str, str]:
    state = secrets.token_urlsafe(32)
    binding = secrets.token_urlsafe(32)
    firestore.client().collection("social_oauth").document(state).create(
        {
            "workspace": workspace_id,
            "uid": owner,
            "mode": config.mode,
            "phase": "authorize",
            "binding": binding,
            "expires_at": datetime.now(UTC) + timedelta(seconds=TTL),
        },
        timeout=5,
    )
    response.set_cookie(
        COOKIE,
        state + "." + binding,
        max_age=TTL,
        httponly=True,
        samesite="lax",
        secure=config.mode == "live",
        path="/api/v1",
    )
    response.headers["Cache-Control"] = "no-store"
    return {"url": config.provider.authorize(state), "mode": config.mode}


@router.get("/oauth/facebook/callback")
def callback(
    request: Request, config: Config, state: str = "", code: str = "", error: str = ""
) -> RedirectResponse:
    headers = {"Cache-Control": "no-store", "Referrer-Policy": "no-referrer"}

    def failed(reason: str) -> RedirectResponse:
        return RedirectResponse(
            "/accounts?error=" + reason, status_code=303, headers=headers
        )

    db = firestore.client()
    try:
        if state != browser(request)[0]:
            return failed("expired")
        ref = db.collection("social_oauth").document(state)

        @transactional
        def consume(tx: Transaction) -> dict:
            data = read_flow(db, request, config, "authorize", tx)
            tx.delete(ref)
            return data

        flow = consume(db.transaction())
    except HTTPException:
        return failed("expired")
    if error or not code:
        return failed("denied")
    try:
        grants = config.provider.discover(code)
    except ProviderError as exc:
        return failed(exc.reason)
    context = ref.path + "/" + flow["workspace"] + "/" + flow["uid"]
    payload = json.dumps(
        [
            {**g.model_dump(), "access_token": g.access_token.get_secret_value()}
            for g in grants
        ]
    )
    sealed = config.vault.seal(context, payload)
    if len(sealed) > 900000:
        return failed("too_many_pages")
    ref.create({**flow, "phase": "select", "grants": sealed}, timeout=5)
    return RedirectResponse(
        "/accounts/facebook/select", status_code=303, headers=headers
    )


def selection(
    db: Client,
    request: Request,
    config: Connections,
    workspace_id: str,
    owner: str,
    tx: Transaction | None = None,
) -> list[Grant]:
    flow = read_flow(db, request, config, "select", tx)
    if flow["workspace"] != workspace_id or flow["uid"] != owner:
        raise HTTPException(404, "Connection unavailable")
    state, _ = browser(request)
    try:
        payload = config.vault.open(
            f"social_oauth/{state}/{workspace_id}/{owner}", flow["grants"]
        )
    except InvalidToken:
        raise HTTPException(400, "Reconnect Facebook") from None
    return [Grant.model_validate(row) for row in json.loads(payload)]


@router.get(PREFIX + "/facebook/pending")
def pending(
    request: Request, workspace_id: str, owner: Owner, config: Config
) -> list[dict]:
    return [
        {"id": page.id, "name": page.name, "eligible": page.eligible}
        for page in selection(firestore.client(), request, config, workspace_id, owner)
    ]
