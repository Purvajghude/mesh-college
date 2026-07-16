import { Link, Navigate } from 'react-router-dom';
import { getToken } from '../api';

export default function Landing() {
  if (getToken()) return <Navigate to="/deck" replace />;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center justify-between border-b border-line px-6 py-4">
        <span className="font-display text-xl font-black lowercase tracking-tight">mesh</span>
        <Link
          to="/login"
          className="font-display text-xs font-bold uppercase tracking-widest text-graphite transition-colors duration-150 hover:text-ink"
        >
          Log in
        </Link>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-6 text-center">
        <h1 className="rise font-display text-[clamp(4rem,16vw,11rem)] font-black lowercase leading-none tracking-tighter">
          mesh
        </h1>
        <p
          className="rise mt-6 max-w-md font-display text-xl font-semibold lowercase text-graphite"
          style={{ animationDelay: '120ms' }}
        >
          find people whose skills fit yours.
        </p>
        <div className="rise mt-10 flex gap-3" style={{ animationDelay: '240ms' }}>
          <Link
            to="/register"
            className="inline-flex items-center bg-ink px-8 py-4 font-display text-xs font-bold uppercase tracking-widest text-paper transition-all duration-150 ease-out hover:bg-graphite active:scale-[0.97]"
          >
            Start meshing
          </Link>
          <Link
            to="/login"
            className="inline-flex items-center border border-ink px-8 py-4 font-display text-xs font-bold uppercase tracking-widest text-ink transition-all duration-150 ease-out hover:bg-ink hover:text-paper active:scale-[0.97]"
          >
            Log in
          </Link>
        </div>
      </main>

      <footer className="border-t border-line px-6 py-5 text-center">
        <span className="font-mono text-[11px] uppercase tracking-[0.3em] text-graphite">
          NO PHOTOS · JUST SKILLS
        </span>
      </footer>
    </div>
  );
}
