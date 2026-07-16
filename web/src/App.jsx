import { Navigate, NavLink, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Register from './pages/Register';
import Deck from './pages/Deck';
import Matches from './pages/Matches';
import Feed from './pages/Feed';
import Profile from './pages/Profile';
import { getToken } from './api';

function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (!getToken()) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }
  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <span className="font-mono text-xs uppercase tracking-widest text-graphite">
          loading…
        </span>
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return (
    <div className="flex min-h-screen flex-col">
      <Nav />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-16 pt-8 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}

function Nav() {
  const link =
    'font-display text-xs font-bold uppercase tracking-widest px-3 py-2 transition-colors duration-150';
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/95 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
        <NavLink to="/deck" className="font-display text-2xl font-black lowercase tracking-tight">
          mesh
        </NavLink>
        <nav className="flex items-center gap-1">
          {[
            ['/deck', 'Deck'],
            ['/matches', 'Matches'],
            ['/feed', 'Feed'],
            ['/profile', 'You'],
          ].map(([to, label]) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `${link} ${isActive ? 'bg-ink text-paper' : 'text-graphite hover:text-ink'}`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
      </div>
    </header>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route element={<RequireAuth />}>
        <Route path="/deck" element={<Deck />} />
        <Route path="/matches" element={<Matches />} />
        <Route path="/feed" element={<Feed />} />
        <Route path="/profile" element={<Profile />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
