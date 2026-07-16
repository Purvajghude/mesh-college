"""Pydantic request/response schemas + shared JSON serialization helpers.

Responses that are trivially assembled (deck cards, feed items, chat frames)
are built with the dict helpers at the bottom so their shape stays in one
place and timestamps are always UTC ISO-8601 with a trailing 'Z'.
"""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, EmailStr, Field

from . import models

# ── Auth ─────────────────────────────────────────────────────────────────────


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    display_name: str = Field(min_length=1, max_length=80)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


# ── Profile & skills ─────────────────────────────────────────────────────────


class ProfileUpdate(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=80)
    avatar_seed: str | None = Field(default=None, min_length=1, max_length=80)
    vibe_statement: str | None = Field(default=None, max_length=240)


class SkillAdd(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    weight: float = 0.5  # clamped to [0, 1] server-side


# ── Swipes ───────────────────────────────────────────────────────────────────


class SwipeRequest(BaseModel):
    target_id: int
    direction: Literal["left", "right"]


# ── Feed ─────────────────────────────────────────────────────────────────────


class FeedPostCreate(BaseModel):
    kind: Literal["ask", "show", "offer"]
    body: str = Field(min_length=1, max_length=1000)
    skill_tags: list[str] = Field(default_factory=list, max_length=5)


class CommentCreate(BaseModel):
    body: str = Field(min_length=1, max_length=500)


# ── Serialization helpers (single source of truth for response shapes) ──────


def iso_z(dt: datetime) -> str:
    """Naive-UTC datetime -> '2026-07-16T10:30:00Z'."""
    return dt.replace(microsecond=0).isoformat() + "Z"


def skill_json(us: models.UserSkill) -> dict:
    return {"id": us.skill_id, "name": us.skill.name, "weight": us.weight}


def user_public(user: models.User, *, with_skills: bool = True) -> dict:
    """How a user appears to OTHERS — the email is never exposed."""
    out = {
        "id": user.id,
        "email_hidden": True,
        "display_name": user.display_name,
        "avatar_seed": user.avatar_seed,
        "vibe_statement": user.vibe_statement,
    }
    if with_skills:
        out["skills"] = [skill_json(us) for us in user.skills]
    return out


def user_private(user: models.User, *, with_skills: bool = True) -> dict:
    """The caller's own profile — includes their email."""
    out = {
        "id": user.id,
        "email": user.email,
        "display_name": user.display_name,
        "avatar_seed": user.avatar_seed,
        "vibe_statement": user.vibe_statement,
    }
    if with_skills:
        out["skills"] = [skill_json(us) for us in user.skills]
    return out


def message_json(m: models.Message) -> dict:
    return {
        "id": m.id,
        "match_id": m.match_id,
        "sender_id": m.sender_id,
        "body": m.body,
        "sent_at": iso_z(m.sent_at),
    }
