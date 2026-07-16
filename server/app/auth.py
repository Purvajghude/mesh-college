"""Authentication — bcrypt password hashing + HS256 JWTs.

Tokens carry {"sub": "<user_id>", "exp": <unix ts>} and expire after 7 days.
`get_current_user` is the dependency every protected route uses; the WebSocket
handler reuses `decode_token` because upgrades can't carry an Authorization
header (the JWT rides in a query param instead).
"""

import os
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, HTTPException, Request
from passlib.context import CryptContext
from sqlalchemy.orm import Session

from .db import get_db
from .models import User

JWT_SECRET = os.environ.get("JWT_SECRET", "dev-only-insecure-secret")
JWT_ALGORITHM = "HS256"
TOKEN_TTL = timedelta(days=7)

_pwd = CryptContext(schemes=["bcrypt"], deprecated="auto")


# ── Passwords ────────────────────────────────────────────────────────────────


def hash_password(plain: str) -> str:
    return _pwd.hash(plain)


def verify_password(plain: str, hashed: str) -> bool:
    return _pwd.verify(plain, hashed)


# ── Tokens ───────────────────────────────────────────────────────────────────


def create_access_token(user_id: int) -> str:
    payload = {
        "sub": str(user_id),
        "exp": datetime.now(timezone.utc) + TOKEN_TTL,
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def decode_token(token: str) -> int | None:
    """Returns the user id, or None for any invalid/expired token."""
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        return int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        return None


# ── FastAPI dependency ───────────────────────────────────────────────────────


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    """Resolve `Authorization: Bearer <jwt>` to a User row, or 401."""
    unauthorized = HTTPException(status_code=401, detail="Not authenticated")

    header = request.headers.get("Authorization", "")
    if not header.startswith("Bearer "):
        raise unauthorized

    user_id = decode_token(header.removeprefix("Bearer ").strip())
    if user_id is None:
        raise unauthorized

    user = db.get(User, user_id)
    if user is None:
        raise unauthorized
    return user
