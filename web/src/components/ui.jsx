import { avatarUrl } from '../api';

// ---- shared editorial primitives ----

export function Avatar({ seed, size = 48, className = '' }) {
  return (
    <img
      src={avatarUrl(seed)}
      alt=""
      width={size}
      height={size}
      className={`shrink-0 rounded-full border border-line bg-snow ${className}`}
      style={{ width: size, height: size }}
      draggable={false}
    />
  );
}

// weight 0..1 → five dot pips
export function Pips({ weight = 0.5 }) {
  const filled = Math.max(1, Math.round(Number(weight) * 5));
  return (
    <span className="inline-flex items-center gap-[3px]" aria-label={`weight ${weight}`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <span
          key={i}
          className={`h-[5px] w-[5px] rounded-full ${i < filled ? 'bg-ink' : 'bg-line'}`}
        />
      ))}
    </span>
  );
}

export function SkillChip({ name, weight, onRemove }) {
  return (
    <span className="inline-flex items-center gap-2 border border-line bg-snow px-2.5 py-1 font-mono text-[11px] lowercase tracking-tight text-ink">
      {name}
      {weight !== undefined && <Pips weight={weight} />}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="ml-0.5 text-graphite transition-colors duration-150 hover:text-brick"
          aria-label={`remove ${name}`}
        >
          ×
        </button>
      )}
    </span>
  );
}

export function Button({ children, variant = 'primary', className = '', ...props }) {
  const base =
    'inline-flex items-center justify-center gap-2 font-display font-bold uppercase tracking-widest text-xs px-5 py-3 transition-all duration-150 ease-out active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none';
  const styles = {
    primary: 'bg-ink text-paper hover:bg-graphite',
    outline: 'border border-ink text-ink bg-transparent hover:bg-ink hover:text-paper',
    ghost: 'text-graphite hover:text-ink',
  };
  return (
    <button className={`${base} ${styles[variant]} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function Field({ label, error, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-widest text-graphite">
        {label}
      </span>
      {children}
      {error && <span className="mt-1 block text-xs text-brick">{error}</span>}
    </label>
  );
}

export const inputClass =
  'w-full border border-line bg-snow px-3 py-2.5 text-sm text-ink placeholder:text-graphite/60 outline-none transition-colors duration-150 focus:border-ink';

export function ErrorNote({ children }) {
  if (!children) return null;
  return (
    <p className="border border-brick/40 bg-brick/5 px-3 py-2 text-xs text-brick" role="alert">
      {children}
    </p>
  );
}

export function EmptyState({ title, hint }) {
  return (
    <div className="flex flex-col items-center gap-2 border border-dashed border-line px-8 py-16 text-center">
      <p className="font-display text-lg font-bold uppercase tracking-wide text-ink">{title}</p>
      {hint && <p className="max-w-sm text-sm text-graphite">{hint}</p>}
    </div>
  );
}

export function timeAgo(iso) {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  const s = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (s < 60) return 'now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d`;
  return new Date(iso).toLocaleDateString();
}
