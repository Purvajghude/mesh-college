import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { Avatar, Button, EmptyState, ErrorNote, SkillChip } from '../components/ui';

const SWIPE_THRESHOLD = 120;

export default function Deck() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [cards, setCards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [match, setMatch] = useState(null); // { matchId, other }
  const [leaving, setLeaving] = useState(null); // { id, dir } card animating off

  // drag state for the top card
  const [drag, setDrag] = useState({ dx: 0, dy: 0, active: false });
  const dragRef = useRef({ startX: 0, startY: 0, pointerId: null });
  const busyRef = useRef(false);

  const loadDeck = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api('/deck?limit=20');
      setCards(res.cards || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDeck();
  }, [loadDeck]);

  const commitSwipe = useCallback(
    async (card, direction) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setLeaving({ id: card.id, dir: direction === 'right' ? 1 : -1 });
      setDrag({ dx: 0, dy: 0, active: false });

      try {
        const res = await api('/swipe', {
          method: 'POST',
          body: { target_id: card.id, direction },
        });
        if (res.matched) {
          setMatch({ matchId: res.match_id, other: card });
        }
      } catch (err) {
        // 409 (already swiped) — drop the card silently; anything else, surface it
        if (err.status !== 409) setError(err.message);
      }

      // let the exit animation play, then pop the card
      setTimeout(() => {
        setCards((prev) => prev.filter((c) => c.id !== card.id));
        setLeaving(null);
        busyRef.current = false;
      }, 240);
    },
    []
  );

  // ---- pointer drag handlers (top card only) ----
  function onPointerDown(e) {
    if (busyRef.current) return;
    dragRef.current = { startX: e.clientX, startY: e.clientY, pointerId: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ dx: 0, dy: 0, active: true });
  }

  function onPointerMove(e) {
    if (!drag.active) return;
    setDrag((d) => ({
      ...d,
      dx: e.clientX - dragRef.current.startX,
      dy: e.clientY - dragRef.current.startY,
    }));
  }

  function onPointerUp() {
    if (!drag.active) return;
    const { dx } = drag;
    const top = cards[0];
    if (top && Math.abs(dx) > SWIPE_THRESHOLD) {
      commitSwipe(top, dx > 0 ? 'right' : 'left');
    } else {
      setDrag({ dx: 0, dy: 0, active: false });
    }
  }

  const top = cards[0];
  const isLeaving = leaving && top && leaving.id === top.id;
  const dx = isLeaving ? leaving.dir * (window.innerWidth || 800) : drag.dx;
  const dy = isLeaving ? -40 : drag.dy * 0.4;
  const rot = dx * 0.08;
  const stamp = Math.min(1, Math.abs(drag.dx) / SWIPE_THRESHOLD);

  return (
    <div className="mx-auto flex max-w-md flex-col items-center">
      <div className="mb-6 w-full">
        <h1 className="font-display text-3xl font-black uppercase tracking-tight">Deck</h1>
        <p className="mt-1 text-sm text-graphite">
          Ranked by complementarity — people who fill your gaps.
        </p>
      </div>

      <ErrorNote>{error}</ErrorNote>

      {loading ? (
        <div className="flex h-[480px] w-full items-center justify-center border border-dashed border-line">
          <span className="font-mono text-xs uppercase tracking-widest text-graphite">
            compiling your deck…
          </span>
        </div>
      ) : !top ? (
        <div className="w-full">
          <EmptyState
            title="Deck exhausted"
            hint="You've seen everyone for now. Check back when new builders join, or revisit your skills to reshuffle the ranking."
          />
          <div className="mt-4 flex justify-center">
            <Button variant="outline" onClick={loadDeck}>
              Refresh deck
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="relative h-[520px] w-full select-none">
            {/* under-cards for stack depth */}
            {cards.slice(1, 3).map((c, i) => (
              <div
                key={c.id}
                className="absolute inset-0 border border-line bg-snow transition-transform duration-200 ease-out"
                style={{
                  transform: `translateY(${(i + 1) * 10}px) scale(${1 - (i + 1) * 0.03})`,
                  zIndex: 2 - i,
                }}
              />
            ))}

            {/* top card */}
            <div
              className="absolute inset-0 z-10 flex cursor-grab touch-none flex-col border border-line bg-snow p-6 active:cursor-grabbing"
              style={{
                transform: `translate(${dx}px, ${dy}px) rotate(${rot}deg)`,
                transition: drag.active ? 'none' : 'transform 0.24s ease-out',
                opacity: isLeaving ? 0 : 1,
              }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            >
              {/* MESH / NOPE stamps while dragging */}
              <span
                className="pointer-events-none absolute left-5 top-5 -rotate-12 border-4 border-pine px-3 py-1 font-display text-2xl font-black uppercase tracking-widest text-pine"
                style={{ opacity: drag.dx > 0 ? stamp : 0 }}
              >
                MESH
              </span>
              <span
                className="pointer-events-none absolute right-5 top-5 rotate-12 border-4 border-brick px-3 py-1 font-display text-2xl font-black uppercase tracking-widest text-brick"
                style={{ opacity: drag.dx < 0 ? stamp : 0 }}
              >
                NOPE
              </span>

              <div className="flex items-start justify-between">
                <Avatar seed={top.avatar_seed} size={88} />
                <span className="font-mono text-[11px] uppercase tracking-widest text-graphite">
                  fit {Number(top.score ?? 0).toFixed(2)}
                </span>
              </div>

              <h2 className="mt-5 font-display text-3xl font-black leading-tight tracking-tight">
                {top.display_name}
              </h2>
              {top.vibe_statement && (
                <p className="mt-2 text-[15px] leading-relaxed text-graphite">
                  “{top.vibe_statement}”
                </p>
              )}

              <div className="mt-5 flex flex-wrap gap-2">
                {(top.skills || []).slice(0, 8).map((s) => (
                  <SkillChip key={s.id} name={s.name} weight={s.weight} />
                ))}
                {(top.skills || []).length > 8 && (
                  <span className="font-mono text-[11px] text-graphite">
                    +{top.skills.length - 8} more
                  </span>
                )}
              </div>

              {top.explanation && (
                <div className="mt-auto border-t border-line pt-4">
                  <span className="mb-1 block font-mono text-[10px] uppercase tracking-[0.25em] text-graphite">
                    WHY
                  </span>
                  <p className="font-display text-sm font-semibold lowercase text-ink">
                    {top.explanation}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="mt-6 flex items-center gap-4">
            <button
              type="button"
              onClick={() => commitSwipe(top, 'left')}
              className="border border-ink px-8 py-4 font-display text-sm font-black uppercase tracking-widest text-ink transition-all duration-150 ease-out hover:bg-ink hover:text-paper active:scale-[0.97]"
            >
              Nope
            </button>
            <button
              type="button"
              onClick={() => commitSwipe(top, 'right')}
              className="bg-ink px-10 py-4 font-display text-sm font-black uppercase tracking-widest text-paper transition-all duration-150 ease-out hover:bg-graphite active:scale-[0.97]"
            >
              Mesh
            </button>
          </div>
          <p className="mt-3 font-mono text-[10px] uppercase tracking-widest text-graphite">
            or drag the card
          </p>
        </>
      )}

      {match && (
        <MatchModal
          matchId={match.matchId}
          me={user}
          other={match.other}
          onClose={() => setMatch(null)}
          onSayHi={() => navigate(`/matches?m=${match.matchId}`)}
        />
      )}
    </div>
  );
}

function MatchModal({ matchId, me, other, onClose, onSayHi }) {
  const [pitches, setPitches] = useState(null);
  const [pitchIdx, setPitchIdx] = useState(0);

  useEffect(() => {
    let alive = true;
    api(`/matches/${matchId}/pitches`)
      .then((res) => alive && setPitches(res))
      .catch(() => alive && setPitches({ pitches: [] }));
    return () => {
      alive = false;
    };
  }, [matchId]);

  const pitch = pitches?.pitches?.[pitchIdx];

  return (
    <div className="fade-in fixed inset-0 z-50 flex items-center justify-center bg-ink/70 px-4">
      <div className="bloom w-full max-w-md border border-ink bg-snow p-8">
        <p className="text-center font-mono text-[11px] uppercase tracking-[0.3em] text-pine">
          mutual mesh
        </p>
        <h2 className="mt-2 text-center font-display text-4xl font-black uppercase tracking-tight">
          It&apos;s a mesh
        </h2>

        <div className="mt-6 flex items-center justify-center gap-[-8px]">
          <Avatar seed={me?.avatar_seed} size={72} className="z-10" />
          <span className="mx-3 font-display text-2xl font-black">×</span>
          <Avatar seed={other?.avatar_seed} size={72} />
        </div>
        <p className="mt-3 text-center text-sm text-graphite">
          You and <span className="font-semibold text-ink">{other?.display_name}</span> both
          swiped right.
        </p>

        <div className="mt-6 border border-line bg-paper p-4">
          {!pitches ? (
            <p className="font-mono text-[11px] uppercase tracking-widest text-graphite">
              generating pitches…
            </p>
          ) : pitch ? (
            <>
              <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-graphite">
                build together · {pitchIdx + 1}/{pitches.pitches.length}
              </span>
              <h3 className="mt-1 font-display text-lg font-bold leading-snug">{pitch.title}</h3>
              <p className="mt-1 text-sm text-graphite">{pitch.one_liner}</p>
              {pitch.uses_skills?.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {pitch.uses_skills.map((s) => (
                    <span
                      key={s}
                      className="border border-line bg-snow px-2 py-0.5 font-mono text-[10px] lowercase"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              )}
              {pitches.pitches.length > 1 && (
                <button
                  type="button"
                  onClick={() => setPitchIdx((i) => (i + 1) % pitches.pitches.length)}
                  className="mt-3 font-mono text-[11px] uppercase tracking-widest text-graphite underline underline-offset-4 transition-colors duration-150 hover:text-ink"
                >
                  next pitch →
                </button>
              )}
            </>
          ) : (
            <p className="text-sm text-graphite">Pitches will appear in your chat.</p>
          )}
        </div>

        <div className="mt-6 flex gap-3">
          <Button className="flex-1" onClick={onSayHi}>
            Say hi
          </Button>
          <Button variant="outline" className="flex-1" onClick={onClose}>
            Keep swiping
          </Button>
        </div>
      </div>
    </div>
  );
}
