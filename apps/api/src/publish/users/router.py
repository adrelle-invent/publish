from fastapi import APIRouter, HTTPException
from firebase_admin import firestore

from publish.core.auth import CurrentIdentity
from publish.users.service import User, bootstrap

router = APIRouter()


@router.post("/auth/bootstrap")
def initialize(identity: CurrentIdentity) -> User:
    return bootstrap(firestore.client(), identity)


@router.get("/users/me")
def me(identity: CurrentIdentity) -> User:
    snapshot = (
        firestore.client().collection("users").document(identity.uid).get(timeout=5)
    )
    if not snapshot.exists:
        raise HTTPException(404, "User profile missing")
    return User.model_validate(snapshot.to_dict())
