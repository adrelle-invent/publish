from datetime import UTC, datetime
from typing import Literal

from cryptography.fernet import InvalidToken
from fastapi import APIRouter, HTTPException, Request, Response
from firebase_admin import firestore
from google.cloud.firestore_v1 import Transaction, transactional
from pydantic import BaseModel, Field

from publish.accounts.flow import COOKIE, PREFIX, Config, browser, selection
from publish.integrations.base import ProviderError
from publish.workspaces.dependencies import Owner

router = APIRouter(prefix=PREFIX)


class Account(BaseModel):
    id: str
    provider: Literal["facebook"] = "facebook"
    mode: Literal["mock", "live"]
    provider_account_id: str
    name: str
    avatar_url: str | None = None
    capabilities: list[str]
    connected_by: str
    connected_at: datetime
    updated_at: datetime
    last_validated_at: datetime | None = None
    status: Literal[
        "connected", "disconnected", "revoked", "expired", "insufficient_permissions"
    ] = "connected"


class Choice(BaseModel):
    page_ids: list[str] = Field(min_length=1, max_length=100)


@router.get("")
def accounts(workspace_id: str, owner: Owner, config: Config) -> dict:
    ref = firestore.client().collection("workspaces").document(workspace_id)
    rows = ref.collection("social_accounts").get(timeout=5)
    items = [Account.model_validate(r.to_dict()) for r in rows]
    return {
        "mode": config.mode,
        "publishing_enabled": config.provider.publishing_enabled,
        "accounts": [
            item
            for item in items
            if item.mode == config.mode and item.status != "disconnected"
        ],
    }


@router.post("/facebook/confirm")
def confirm(
    workspace_id: str,
    owner: Owner,
    request: Request,
    response: Response,
    choice: Choice,
    config: Config,
) -> list[Account]:
    db = firestore.client()
    ref = db.collection("workspaces").document(workspace_id)
    state, _ = browser(request)

    @transactional
    def store(tx: Transaction) -> list[Account]:
        grants = selection(db, request, config, workspace_id, owner, tx)
        requested = set(choice.page_ids)
        chosen = [g for g in grants if g.id in requested and g.eligible]
        if len(chosen) != len(requested):
            raise HTTPException(400, "Select eligible Pages")
        result = []
        for page in chosen:
            account_id = f"facebook_{config.mode}_{page.id}"
            credential = ref.collection("social_credentials").document(account_id)
            now = datetime.now(UTC)
            account = Account(
                id=account_id,
                mode=config.mode,
                provider_account_id=page.id,
                name=page.name,
                capabilities=["create_content"]
                + (["publish"] if page.can_publish else []),
                connected_by=owner,
                connected_at=now,
                updated_at=now,
            )
            tx.set(
                ref.collection("social_accounts").document(account_id),
                account.model_dump(),
            )
            tx.set(
                credential,
                {
                    "ciphertext": config.vault.seal(
                        credential.path, page.access_token.get_secret_value()
                    )
                },
            )
            result.append(account)
        tx.delete(db.collection("social_oauth").document(state))
        return result

    result = store(db.transaction())
    response.delete_cookie(COOKIE, path="/api/v1")
    return result


@router.delete("/facebook/pending")
def cancel(
    request: Request,
    workspace_id: str,
    owner: Owner,
    config: Config,
    response: Response,
) -> dict:
    db = firestore.client()
    state, _ = browser(request)
    selection(db, request, config, workspace_id, owner)
    db.collection("social_oauth").document(state).delete(timeout=5)
    response.delete_cookie(COOKIE, path="/api/v1")
    return {"canceled": True}


@router.post("/{account_id}/validate")
def validate(
    workspace_id: str, account_id: str, owner: Owner, config: Config
) -> Account:
    db = firestore.client()
    ref = db.collection("workspaces").document(workspace_id)
    credentials = ref.collection("social_credentials").document(account_id)
    account_ref = ref.collection("social_accounts").document(account_id)
    data = account_ref.get(timeout=5).to_dict()
    snapshot = credentials.get(timeout=5)
    record = snapshot.to_dict()
    if (
        not record
        or not data
        or data["mode"] != config.mode
        or data["status"] == "disconnected"
    ):
        raise HTTPException(404, "Account unavailable")
    account = Account.model_validate(data)
    try:
        token = config.vault.open(credentials.path, record["ciphertext"])
        config.provider.validate(account.provider_account_id, token)
        account.status = "connected"
    except InvalidToken:
        raise HTTPException(503, "Credential key unavailable") from None
    except ProviderError as error:
        if error.reason == "rate_limited":
            raise HTTPException(429, "Facebook rate limit reached") from None
        if error.reason not in ("revoked", "expired", "insufficient_permissions"):
            raise HTTPException(503, "Facebook unavailable") from None
        account.status = error.reason
    account.updated_at = account.last_validated_at = datetime.now(UTC)

    @transactional
    def persist(tx: Transaction) -> None:
        current = credentials.get(transaction=tx, timeout=5)
        if not current.exists or current.update_time != snapshot.update_time:
            raise HTTPException(409, "Account changed during validation")
        tx.update(
            account_ref,
            {
                "status": account.status,
                "last_validated_at": account.last_validated_at,
                "updated_at": account.updated_at,
            },
        )

    persist(db.transaction())
    return account


@router.delete("/{account_id}")
def disconnect(
    workspace_id: str, account_id: str, owner: Owner, config: Config
) -> dict:
    db = firestore.client()
    ref = db.collection("workspaces").document(workspace_id)
    account = ref.collection("social_accounts").document(account_id)

    @transactional
    def remove(tx: Transaction) -> None:
        data = account.get(transaction=tx, timeout=5).to_dict()
        if not data or data["mode"] != config.mode:
            raise HTTPException(404, "Account unavailable")
        tx.delete(ref.collection("social_credentials").document(account_id))
        tx.update(account, {"status": "disconnected", "updated_at": datetime.now(UTC)})

    remove(db.transaction())
    return {"status": "disconnected"}
