"""Skill embeddings — real sentence vectors when available, never a hard dependency.

Strategy (decided lazily, once per process):
  1. Try fastembed (all-MiniLM-L6-v2, 384-dim) — real semantic similarity.
  2. If the import or model download fails for ANY reason, fall back to a
     deterministic hashing pseudo-embedding (64-dim, stable per skill name)
     so the demo never breaks. Hash vectors are ~orthogonal for different
     names, which still gives sane "novel vs shared" behavior in the ranker.

Every vector is unit-normalized, so cosine similarity == dot product and the
ranking engine stays pure Python at serve time.
"""

from __future__ import annotations

import hashlib
import math

from sqlalchemy.orm import Session

from ..models import User

_FALLBACK_DIM = 64

# None = not decided yet; then either a fastembed TextEmbedding or "hash".
_backend = None


def _normalize(vec: list[float]) -> list[float]:
    norm = math.sqrt(sum(x * x for x in vec))
    return [x / norm for x in vec] if norm > 0 else vec


def _hash_embedding(name: str) -> list[float]:
    """Deterministic 64-dim pseudo-embedding: SHA-256 stretched over the name.

    Stable across processes and platforms — the same skill name always maps
    to the same unit vector.
    """
    values: list[float] = []
    counter = 0
    data = name.encode("utf-8")
    while len(values) < _FALLBACK_DIM:
        digest = hashlib.sha256(data + counter.to_bytes(2, "big")).digest()
        # 32 bytes -> 16 signed values in [-1, 1]
        for hi, lo in zip(digest[0::2], digest[1::2]):
            values.append((((hi << 8) | lo) / 65535.0) * 2.0 - 1.0)
        counter += 1
    return _normalize(values[:_FALLBACK_DIM])


def _get_backend():
    """Resolve the embedding backend once; cache the decision."""
    global _backend
    if _backend is None:
        try:
            from fastembed import TextEmbedding  # optional dependency

            _backend = TextEmbedding("sentence-transformers/all-MiniLM-L6-v2")
        except Exception:
            _backend = "hash"
    return _backend


def embed_skill(name: str) -> list[float]:
    """Unit-norm embedding for a skill name (lowercased/trimmed by the caller)."""
    backend = _get_backend()
    if backend == "hash":
        return _hash_embedding(name)
    try:
        vec = list(next(iter(backend.embed([name]))))
        return _normalize([float(x) for x in vec])
    except Exception:
        # Model hiccup mid-run — degrade gracefully rather than 500.
        return _hash_embedding(name)


def recompute_profile_vector(db: Session, user: User) -> None:
    """user.profile_vector = weighted mean of skill vectors, re-normalized.

    Called on every skill add/remove/weight change. Sets NULL when the user
    has no skills. (Caller commits.)
    """
    pairs = [(us.skill.embedding, us.weight) for us in user.skills if us.skill.embedding]
    if not pairs:
        user.profile_vector = None
        return

    # zip-truncate to the shortest dimension in case the DB mixes backends
    # (e.g. seeded with fastembed, later run without it).
    dim = min(len(vec) for vec, _ in pairs)
    acc = [0.0] * dim
    for vec, weight in pairs:
        for i in range(dim):
            acc[i] += vec[i] * weight
    user.profile_vector = _normalize(acc)
