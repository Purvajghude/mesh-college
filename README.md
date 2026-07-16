# Mesh

A skill-matching web app for student builders. Instead of matching people who are *similar*, Mesh ranks a swipe deck by **complementarity** — "can these two build something neither could alone?" A mutual right-swipe creates a match, opens a live chat, and an AI engine pitches three concrete projects the pair could build together.

Full-stack mini project: self-written REST + WebSocket backend, no BaaS.

## Features

- Email + password auth (bcrypt + JWT)
- Profile with DiceBear avatar and a one-line "vibe statement"
- Open-vocabulary skills with weights (0–1) — add anything, remove anytime
- Swipe deck ranked by a complementarity engine (gap-fill score, shared-ground gate, reciprocity, learned taste), each card with a human-readable "why"
- Mutual right-swipe → match → per-match chat over WebSocket with persisted history
- Community feed: ask / show / offer posts, upvote toggle, comments
- AI collaboration pitches per match via Groq (`llama-3.3-70b-versatile`), with a deterministic template fallback when no `GROQ_API_KEY` is set

## Stack

| Layer | Tech |
|---|---|
| Frontend | React + Vite + Tailwind CSS |
| Backend | Python FastAPI, SQLAlchemy, SQLite, python-jose (JWT), passlib[bcrypt], WebSockets |
| AI | Groq API (optional — graceful fallback) |

## Running it

### 1. Server (port 8020)

```bash
cd server
python -m venv venv
venv\Scripts\activate          # Windows  (source venv/bin/activate on mac/linux)
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8020
```

Optional: create `server/.env` with `GROQ_API_KEY=...` to enable AI pitches (otherwise the template fallback is used). The SQLite db file (`mesh.db`) is created automatically on first run.

### 2. Web (port 5173)

```bash
cd web
npm install
npm run dev
```

Open http://localhost:5173 — the Vite dev server proxies `/api` and `/ws` to `localhost:8020`.

## Folder map

```
docs/
  API_CONTRACT.md      # every endpoint + WebSocket protocol
  SCHEMA.md            # SQLAlchemy table designs
server/
  app/
    main.py            # FastAPI app, routers, WebSocket endpoint
    models.py          # SQLAlchemy tables
    auth.py            # register/login/JWT deps
    ranking.py         # complementarity deck engine
    embeddings.py      # skill vectors + profile_vector recompute
    pitches.py         # Groq call + deterministic fallback
    routers/           # profile, skills, deck, swipe, matches, feed
  requirements.txt
web/
  src/
    api/               # fetch client + ws client
    pages/             # Login, Deck, Matches, Chat, Feed, Profile
    components/        # cards, composer, pitch panel
  index.html           # Google Fonts (Archivo, Space Mono)
  tailwind.config.js   # monochrome editorial palette
```

## Design language

Monochrome editorial: paper `#EDEAE3` background, snow `#F7F5F0` cards, ink `#15130F` text, graphite `#57534A` muted, `#D6D0C4` borders. Display type in Archivo, tags/counters in Space Mono. Colour appears only as signal — pine `#2E6B4F` for success, brick `#8A2D22` for errors.
