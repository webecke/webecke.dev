/** Birdle's bird: a round little chick, and the icon on the games list. */
import { cn } from '@webecke/ui';

export function Bird({ className, happy = false }: { className?: string; happy?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      {/* Tail and feet */}
      <path d="M10 36 2 30l2 10z" fill="#e07b00" />
      <path d="M26 54v5m-3 0h6m7-5v5m-3 0h6" stroke="#e07b00" strokeWidth="2.5" strokeLinecap="round" />
      {/* Body, belly and wing */}
      <ellipse cx="32" cy="36" rx="22" ry="20" fill="#ffb703" />
      <ellipse cx="35" cy="42" rx="13" ry="11" fill="#ffe08a" />
      <path d="M14 36c4-8 14-9 18-3-4 9-13 10-18 3z" fill="#f59e0b" />
      {/* Tuft */}
      <path d="M30 17c-2-6 2-9 5-8-3 2-2 5 0 8z" fill="#f59e0b" />
      {/* Eye and beak */}
      {happy ? (
        <path d="M39 27q3-4 6 0" stroke="#1f2937" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      ) : (
        <>
          <circle cx="42" cy="28" r="3.6" fill="#1f2937" />
          <circle cx="43.2" cy="26.8" r="1.2" fill="#fff" />
        </>
      )}
      <path d="M50 30l10 3-10 4z" fill="#e85d04" />
      {/* Cheek */}
      <circle cx="44" cy="36" r="3" fill="#fb7185" opacity="0.45" />
    </svg>
  );
}

/** Birdle on the games list: a row of eggs on the sea-blue board, and the bird on top. */
export function BirdleIcon({ className }: { className?: string }) {
  return (
    <div className={cn('scene-sky relative flex flex-col items-center justify-end gap-0.5 overflow-hidden rounded-2xl p-1.5 shadow-sm', className)} aria-hidden>
      <Bird className="w-[66%]" />
      <div className="flex w-full justify-center gap-[6%]">
        <span className="egg egg-hit aspect-[4/5] w-[27%]" />
        <span className="egg egg-near aspect-[4/5] w-[27%]" />
        <span className="egg egg-miss aspect-[4/5] w-[27%]" />
      </div>
    </div>
  );
}
