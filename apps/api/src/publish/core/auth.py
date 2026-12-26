from time import time
from typing import Annotated

from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from firebase_admin import auth
from firebase_admin.exceptions import FirebaseError
from pydantic import BaseModel


class Identity(BaseModel):
    uid: str
    email: str
    display_name: str | None = None
    photo_url: str | None = None


def unauthorized() -> HTTPException:
    return HTTPException(401, "Sign in again", headers={"WWW-Authenticate": "Bearer"})


def current_identity(
    request: Request,
    token: Annotated[
        HTTPAuthorizationCredentials | None, Depends(HTTPBearer(auto_error=False))
    ],
) -> Identity:
    if not token:
        raise unauthorized()
    if not request.app.state.firebase_enabled:
        raise HTTPException(503, "Authentication is unavailable")
    try:
        claims = auth.verify_id_token(
            token.credentials,
            check_revoked=getattr(request.app.state, "check_revoked", False),
        )
    except (
        ValueError,
        auth.InvalidIdTokenError,
        auth.UserDisabledError,
        auth.UserNotFoundError,
    ):
        raise unauthorized() from None
    except FirebaseError:
        raise HTTPException(503, "Authentication is unavailable") from None
    uid = claims.get("uid")
    email = claims.get("email")
    expiry = claims.get("exp")
    if (
        not isinstance(uid, str)
        or not uid
        or "/" in uid
        or uid in (".", "..")
        or not isinstance(email, str)
        or not email
        or not isinstance(expiry, int)
        or expiry <= time()
    ):
        raise unauthorized()
    return Identity(
        uid=uid,
        email=email,
        display_name=claims.get("name"),
        photo_url=claims.get("picture"),
    )


CurrentIdentity = Annotated[Identity, Depends(current_identity)]
