# Mesh — Database Schema (SQLAlchemy + SQLite)

Single SQLite file `server/mesh.db`. All models in `server/app/models.py`, declarative base.
Conventions: integer autoincrement PKs, `created_at` = UTC `DateTime` with `default=datetime.utcnow`, all FKs `ondelete="CASCADE"` unless noted.

## Embeddings

- `skills.embedding` — `JSON` column holding a list of floats (unit-normalized vector for the skill name). Computed once when a skill name first enters the vocabulary (hash-based deterministic pseudo-embedding, or a small sentence model if installed — implementation detail, contract is "JSON list of floats, unit norm").
- `users.profile_vector` — `JSON` list of floats; the **weighted mean of the user's skill vectors** (weights from `user_skills.weight`), re-normalized to unit length. Recomputed on every skill add/remove/weight change. `NULL` when the user has no skills.

Cosine similarity == dot product on these unit vectors — the ranking engine is pure Python, no ML dependency at serve time.

## Tables

### users
| column | type | notes |
|---|---|---|
| id | Integer PK | |
| email | String(255) | `unique=True, index=True, nullable=False`, lowercased |
| password_hash | String(128) | bcrypt, `nullable=False` |
| display_name | String(80) | `nullable=False` |
| avatar_seed | String(80) | `nullable=False`, default = slug(display_name); frontend builds DiceBear URL |
| vibe_statement | String(240) | nullable |
| profile_vector | JSON | list[float] or NULL |
| created_at | DateTime | |

### skills — global open vocabulary
| column | type | notes |
|---|---|---|
| id | Integer PK | |
| name | String(60) | `unique=True, index=True, nullable=False`, lowercase/trimmed |
| embedding | JSON | list[float], unit norm, `nullable=False` |
| created_at | DateTime | |

### user_skills — association with weight
| column | type | notes |
|---|---|---|
| id | Integer PK | |
| user_id | Integer FK → users.id | `nullable=False, index=True` |
| skill_id | Integer FK → skills.id | `nullable=False` |
| weight | Float | `nullable=False`, default 0.5, app-clamped to [0,1] |
| | | `UniqueConstraint(user_id, skill_id)` |

### swipes
| column | type | notes |
|---|---|---|
| id | Integer PK | |
| swiper_id | Integer FK → users.id | `nullable=False, index=True` |
| target_id | Integer FK → users.id | `nullable=False, index=True` |
| direction | String(5) | `"left"` / `"right"`, `nullable=False` |
| created_at | DateTime | |
| | | `UniqueConstraint(swiper_id, target_id)` — one swipe per pair direction |

### matches — mutual right-swipes
| column | type | notes |
|---|---|---|
| id | Integer PK | |
| user_a_id | Integer FK → users.id | `nullable=False, index=True` |
| user_b_id | Integer FK → users.id | `nullable=False, index=True` |
| created_at | DateTime | |
| | | `UniqueConstraint(user_a_id, user_b_id)`; app invariant: `user_a_id < user_b_id` (canonical order prevents duplicate pairs) |

### messages
| column | type | notes |
|---|---|---|
| id | Integer PK | |
| match_id | Integer FK → matches.id | `nullable=False, index=True` |
| sender_id | Integer FK → users.id | `nullable=False` |
| body | String(2000) | `nullable=False` |
| sent_at | DateTime | `index=True` |

### feed_posts
| column | type | notes |
|---|---|---|
| id | Integer PK | |
| author_id | Integer FK → users.id | `nullable=False, index=True` |
| kind | String(10) | `"ask"` / `"show"` / `"offer"`, `nullable=False, index=True` |
| body | String(1000) | `nullable=False` |
| skill_tags | JSON | list[str], default `[]`, max 5 (app-enforced) |
| created_at | DateTime | `index=True` |

### feed_comments
| column | type | notes |
|---|---|---|
| id | Integer PK | |
| post_id | Integer FK → feed_posts.id | `nullable=False, index=True` |
| author_id | Integer FK → users.id | `nullable=False` |
| body | String(500) | `nullable=False` |
| created_at | DateTime | |

### feed_upvotes
| column | type | notes |
|---|---|---|
| id | Integer PK | |
| post_id | Integer FK → feed_posts.id | `nullable=False, index=True` |
| user_id | Integer FK → users.id | `nullable=False` |
| created_at | DateTime | |
| | | `UniqueConstraint(post_id, user_id)` — the upvote toggle deletes/inserts this row |

### collab_pitches — cached AI pitch sets per match
| column | type | notes |
|---|---|---|
| id | Integer PK | |
| match_id | Integer FK → matches.id | `nullable=False, index=True` |
| source | String(10) | `"groq"` / `"fallback"`, `nullable=False` |
| pitches | JSON | list of 3 pitch objects `{title, one_liner, description, uses_skills}` |
| created_at | DateTime | |
| | | One **active** set per match: `regenerate=true` deletes the old row and inserts a new one (keeps `UniqueConstraint(match_id)`) |

## Relationship map

```
users 1─* user_skills *─1 skills
users 1─* swipes (as swiper / as target)
users 2─1 matches 1─* messages
matches 1─1 collab_pitches
users 1─* feed_posts 1─* feed_comments
                     1─* feed_upvotes *─1 users
```

## Derived logic anchored to this schema

- **Match creation** (`POST /swipe`): on a right-swipe, look up `swipes` for `(swiper=target, target=me, direction='right')`; if found, insert into `matches` with canonical `(min_id, max_id)` in the same transaction.
- **Deck exclusion** (`GET /deck`): candidates = users where `id != me` and no `swipes` row with `swiper_id = me AND target_id = candidate`.
- **Taste centroid** (affinity term): mean of `profile_vector` over users I've right-swiped, re-normalized; `None` until I have ≥1 right-swipe with a non-null vector.
- **Reciprocity**: fraction of the candidate's past swipes that were right-swipes; prior `0.7` when they have fewer than 3 swipes.
