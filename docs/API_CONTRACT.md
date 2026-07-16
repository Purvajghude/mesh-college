# Mesh — API Contract

Base URL (dev): `http://localhost:8020`
All request/response bodies are JSON (`Content-Type: application/json`).

## Authentication

- JWT bearer tokens, signed HS256, issued by `/auth/register` and `/auth/login`.
- **Every endpoint requires** `Authorization: Bearer <token>` **except** `POST /auth/register` and `POST /auth/login`.
- Token payload: `{ "sub": "<user_id>", "exp": <unix ts> }`. Expiry: 7 days.
- Missing/invalid/expired token → `401 {"detail": "Not authenticated"}`.
- Acting on a resource you don't own (e.g. another user's match) → `403 {"detail": "Forbidden"}`.
- Unknown resource id → `404 {"detail": "<resource> not found"}`.
- Validation failures → `422` (FastAPI default shape).

Common object shapes used below:

```jsonc
// UserPublic — how any user appears to others
{
  "id": 3,
  "email_hidden": true,          // email is never exposed on public shapes
  "display_name": "Asha Rao",
  "avatar_seed": "asha-rao",     // frontend renders https://api.dicebear.com/9.x/shapes/svg?seed=<avatar_seed>
  "vibe_statement": "I turn hackathon chaos into shipped demos.",
  "skills": [ { "id": 11, "name": "figma", "weight": 0.8 } ]
}

// Skill (as attached to a user)
{ "id": 11, "name": "figma", "weight": 0.8 }
```

---

## Auth

### POST /auth/register  (no auth)

Request:
```json
{ "email": "a@b.com", "password": "min 8 chars", "display_name": "Asha Rao" }
```
Response `201`:
```json
{ "access_token": "<jwt>", "token_type": "bearer", "user": { "id": 3, "email": "a@b.com", "display_name": "Asha Rao", "avatar_seed": "asha-rao", "vibe_statement": null } }
```
Errors: `409 {"detail": "Email already registered"}`. Password is bcrypt-hashed; never returned. `avatar_seed` defaults to a slug of the display name.

### POST /auth/login  (no auth)

Request: `{ "email": "a@b.com", "password": "..." }`
Response `200`: same shape as register.
Errors: `401 {"detail": "Invalid email or password"}` (same message for both failure modes).

### GET /auth/me

Response `200`: the caller's full private profile:
```json
{ "id": 3, "email": "a@b.com", "display_name": "Asha Rao", "avatar_seed": "asha-rao", "vibe_statement": "...", "skills": [ { "id": 11, "name": "figma", "weight": 0.8 } ] }
```

---

## Profile

### GET /profile

Same response as `/auth/me` (caller's own profile).

### PUT /profile

Request (all fields optional; only supplied fields change):
```json
{ "display_name": "Asha R.", "avatar_seed": "new-seed", "vibe_statement": "max 240 chars" }
```
Response `200`: updated profile (same shape as GET /profile).

---

## Skills (open vocabulary)

Skill names are free text, lowercased and trimmed server-side; the global `skills` table is deduplicated by name. Adding a skill computes/reuses its embedding and recomputes the caller's `profile_vector` (weighted mean of skill vectors).

### GET /skills

The caller's skills.
Response `200`: `[ { "id": 11, "name": "figma", "weight": 0.8 }, ... ]`

### POST /skills

Request: `{ "name": "rust", "weight": 0.6 }` — `weight` optional, default `0.5`, clamped to `[0,1]`.
Response `201`: `{ "id": 27, "name": "rust", "weight": 0.6 }`
If the caller already has the skill, the weight is updated instead (idempotent upsert, returns `200`).

### DELETE /skills/{skill_id}

Removes the skill **from the caller** (row in `user_skills`; the global skill row stays). Recomputes `profile_vector`.
Response `204` (no body). `404` if the caller doesn't have that skill.

---

## Deck & Swiping

### GET /deck

Query params: `limit` (default 20, max 50).
Candidates = users who are not me and whom I haven't swiped yet, ranked by the complementarity engine. Response shape mirrors the ranking engine output (`score`, `breakdown`, `explanation` per card):

Response `200`:
```jsonc
{
  "cards": [
    {
      "id": 7,
      "display_name": "Dev Iyer",
      "avatar_seed": "dev-iyer",
      "vibe_statement": "Backend gremlin. Ship > perfect.",
      "skills": [ { "id": 4, "name": "fastapi", "weight": 0.9 } ],
      "score": 0.7421,                       // rounded to 4 dp
      "explanation": "brings fastapi — fills a gap in your stack",
      "breakdown": {
        "complementarity": 0.612,            // gap-fill vs my skills (3 dp)
        "shared_ground": 0.58,               // closest common-ground cosine
        "complement_fit": 0.544,             // complementarity gated by shared_ground
        "reciprocity": 0.7,                  // P(they swipe me back); prior 0.7
        "affinity": 0.5                      // cosine to my right-swipe taste centroid; 0.5 until I've swiped
      }
    }
  ]
}
```
Score = `0.6*complement_fit + 0.2*reciprocity + 0.2*affinity`, then a diversity re-rank demotes near-duplicate profiles. Explanation strings: `"brings <novel> · you connect through <shared>"` when overlap is high, else `"brings <novel> — fills a gap in your stack"`, fallback `"complements your skill set"`.

### POST /swipe

Request: `{ "target_id": 7, "direction": "right" }` — direction ∈ `"left" | "right"`.
Response `200`:
```json
{ "matched": true, "match_id": 12 }
```
`matched` is `true` only when this right-swipe finds an existing right-swipe from the target (mutual) — a `matches` row is created atomically and its id returned. Otherwise `{ "matched": false, "match_id": null }`.
Errors: `409` if the caller already swiped this target; `404` unknown target; `422` if `target_id` is the caller.

---

## Matches & Chat

### GET /matches

Response `200`:
```jsonc
[
  {
    "id": 12,
    "created_at": "2026-07-16T10:30:00Z",
    "other_user": { /* UserPublic */ },
    "last_message": { "sender_id": 7, "body": "yo!", "sent_at": "..." }   // or null
  }
]
```
Ordered by most recent activity.

### GET /matches/{id}/messages

Query params: `limit` (default 50), `before_id` (pagination cursor, optional).
Response `200` (oldest → newest):
```json
[ { "id": 301, "match_id": 12, "sender_id": 7, "body": "yo!", "sent_at": "2026-07-16T10:31:00Z" } ]
```
`403` if the caller isn't a member of the match.

### GET /matches/{id}/pitches

AI collaboration pitches for this match. First call generates and persists 3 pitches (Groq `llama-3.3-70b-versatile`); subsequent calls return the cached set. If `GROQ_API_KEY` is absent or the call fails, a deterministic template fallback fills the same shape (`"source": "fallback"`).

Response `200`:
```jsonc
{
  "match_id": 12,
  "source": "groq",            // "groq" | "fallback"
  "pitches": [
    {
      "id": 1,
      "title": "Skill-Swap Study Planner",
      "one_liner": "A planner that pairs students by complementary skills.",
      "description": "2-4 sentences on what to build and why this pair fits it.",
      "uses_skills": ["figma", "fastapi"]
    }
  ]
}
```
Query param `regenerate=true` forces a fresh generation (replaces the cached set). `403` if not a member.

---

## Feed

### GET /feed

Query params: `kind` (optional filter: `ask|show|offer`), `limit` (default 30), `before_id` (cursor).
Response `200` (newest first):
```jsonc
[
  {
    "id": 55,
    "kind": "ask",                       // "ask" | "show" | "offer"
    "body": "Need someone who knows WebRTC for a weekend demo.",
    "skill_tags": ["webrtc"],
    "author": { /* UserPublic (no skills array on feed cards) */ },
    "created_at": "2026-07-16T09:00:00Z",
    "upvote_count": 4,
    "upvoted_by_me": false,
    "comment_count": 2
  }
]
```

### POST /feed

Request: `{ "kind": "ask", "body": "max 1000 chars", "skill_tags": ["webrtc"] }` — `skill_tags` optional, max 5.
Response `201`: the created post (same shape as list items).

### POST /feed/{id}/upvote

Toggle: upvotes if not upvoted, removes the upvote otherwise. One upvote per user per post (DB unique).
Response `200`: `{ "post_id": 55, "upvoted": true, "upvote_count": 5 }`

### GET /feed/{id}/comments

Response `200` (oldest first):
```json
[ { "id": 9, "post_id": 55, "body": "I can help!", "author": { "id": 7, "display_name": "Dev Iyer", "avatar_seed": "dev-iyer" }, "created_at": "..." } ]
```

### POST /feed/{id}/comments

Request: `{ "body": "max 500 chars" }`
Response `201`: the created comment (same shape as list items).

---

## WebSocket chat

### `WS /ws/chat/{match_id}?token=<jwt>`

Browsers can't set headers on WebSocket upgrades, so the JWT rides in the `token` query param. The server validates the token and match membership **before** accepting; failures close with code `4401` (bad token) or `4403` (not a member).

One socket per (user, match). Frames are JSON text messages.

**Client → server:**
```json
{ "type": "message", "body": "hey, saw the pitch — in?" }
```

**Server → client:**
```jsonc
// echoed to BOTH participants (including the sender, as delivery confirmation);
// the message is persisted to `messages` before broadcast
{ "type": "message", "id": 302, "match_id": 12, "sender_id": 3, "body": "hey, saw the pitch — in?", "sent_at": "2026-07-16T10:32:00Z" }

// presence, sent on join/leave of the other participant
{ "type": "presence", "user_id": 7, "online": true }

// protocol errors (bad frame, empty body, body > 2000 chars) — socket stays open
{ "type": "error", "detail": "body must be 1-2000 chars" }
```

History is **not** replayed over the socket — the client fetches `GET /matches/{id}/messages` on open, then appends live frames. Server ignores unknown `type` values with an `error` frame.
