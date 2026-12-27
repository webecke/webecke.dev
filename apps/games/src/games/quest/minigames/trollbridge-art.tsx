/**
 * Troll Bridge's pictures (shared/quest/minigames/trollbridge.ts), drawn in code: the troll,
 * the five kinds of bridge (seen from above, running up the picture, so the phones' buttons
 * and the TV show the same one), and the minigame's icon. Shapes only, dark outlines.
 */
const INK = '#1f2430';

/** Each bridge's kind on a ridge: they change from ridge to ridge, and no two on one are alike. */
export const bridgeKind = (ridge: number, i: number) => (i + ridge * 2) % 5;
/** A bridge's sign, by its number, never by color alone. */
export const SIGN_COLORS = ['#c0392b', '#1d6fb8', '#8e44ad', '#b9770e', '#0e7c66'];

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** A bridge `w` wide from y 0 down to `h`, centered on x 0. */
export function BridgeArt({ kind, w, h }: { kind: number; w: number; h: number }) {
  const l = -w / 2;
  const line = { stroke: INK, strokeWidth: 4, strokeLinejoin: 'round' as const };
  const rows = (each: number) => range(Math.round(h / each)).map((i) => ({ i, y: (i * h) / Math.round(h / each), s: h / Math.round(h / each) }));
  if (kind === 0)
    // Planks between two rails.
    return (
      <g {...line}>
        {rows(34).map(({ i, y, s }) => (
          <rect key={i} x={l + 6 + (i % 3) * 2} y={y} width={w - 14} height={s - 3} rx={4} fill={i % 2 ? '#c98f56' : '#b87b43'} />
        ))}
        <rect x={l - 4} y={-6} width={16} height={h + 12} rx={7} fill="#7d4e28" />
        <rect x={-l - 12} y={-6} width={16} height={h + 12} rx={7} fill="#7d4e28" />
      </g>
    );
  if (kind === 1)
    // Stone slabs and parapets.
    return (
      <g {...line}>
        <rect x={l} y={-4} width={w} height={h + 8} fill="#8b93a3" />
        {rows(52).map(({ i, y, s }) => (
          <g key={i} fill={i % 2 ? '#aab2c0' : '#b9c0cc'} strokeWidth={3}>
            <rect x={l + 18} y={y} width={(w - 36) * (i % 2 ? 0.38 : 0.6)} height={s} />
            <rect x={l + 18 + (w - 36) * (i % 2 ? 0.38 : 0.6)} y={y} width={(w - 36) * (i % 2 ? 0.62 : 0.4)} height={s} />
            <rect x={l - 4} y={y + 3} width={22} height={s - 6} rx={5} fill="#717a8c" />
            <rect x={-l - 18} y={y + 3} width={22} height={s - 6} rx={5} fill="#717a8c" />
          </g>
        ))}
      </g>
    );
  if (kind === 2)
    // Rope: slats with gaps, and ropes knotted down the sides.
    return (
      <g {...line}>
        {rows(44).map(({ i, y, s }) => (
          <rect key={i} x={l + 8} y={y + s * 0.2} width={w - 16} height={s * 0.55} rx={6} fill={i % 2 ? '#e5c48a' : '#d8b271'} />
        ))}
        {[l + 4, -l - 4].map((x) => (
          <g key={x}>
            <path d={`M${x} -8V${h + 8}`} strokeWidth={15} strokeLinecap="round" />
            <path d={`M${x} -8V${h + 8}`} stroke="#f3e3bd" strokeWidth={8} strokeLinecap="round" strokeDasharray="12 9" />
          </g>
        ))}
      </g>
    );
  if (kind === 3)
    // Three logs side by side.
    return (
      <g {...line}>
        {range(3).map((i) => {
          const s = w / 3;
          const x = l + i * s;
          return (
            <g key={i}>
              <rect x={x} y={-10 + (i % 2) * 8} width={s} height={h + 14} rx={s * 0.3} fill={i === 1 ? '#80604a' : '#6d4f3b'} />
              <path d={`M${x + s * 0.35} ${h * 0.12}v${h * 0.3}M${x + s * 0.65} ${h * 0.5}v${h * 0.32}`} stroke="#4c3527" strokeLinecap="round" />
            </g>
          );
        })}
        <path d={`M${l - 4} ${h * 0.2}h${w + 8}M${l - 4} ${h * 0.8}h${w + 8}`} stroke="#d7bd86" strokeWidth={9} strokeLinecap="round" />
      </g>
    );
  // Red lacquer rails, dark boards, gold caps.
  return (
    <g {...line}>
      <rect x={l} y={-4} width={w} height={h + 8} fill="#4a3440" />
      {rows(28).map(({ i, y }) => (
        <path key={i} d={`M${l + 14} ${y}h${w - 28}`} stroke="#6d4f5e" strokeWidth={3} />
      ))}
      <rect x={l - 5} y={-6} width={18} height={h + 12} rx={5} fill="#d5402f" />
      <rect x={-l - 13} y={-6} width={18} height={h + 12} rx={5} fill="#d5402f" />
      {rows(88).map(({ i, y }) => (
        <g key={i} fill="#f4c542" strokeWidth={3}>
          <circle cx={l + 4} cy={y + 22} r={9} />
          <circle cx={-l - 4} cy={y + 22} r={9} />
        </g>
      ))}
    </g>
  );
}

/** The troll from the waist up, arms in the air, centered on 0, 0: about 220 wide and 200 high. */
export function TrollArt() {
  const line = { stroke: INK, strokeWidth: 6, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  return (
    <g>
      {/* Arms and big hands. */}
      {[-1, 1].map((s) => (
        <g key={s} transform={`scale(${s} 1)`}>
          <path d="M52 62C104 50 106 6 92 -40" fill="none" stroke={INK} strokeWidth={42} strokeLinecap="round" />
          <path d="M52 62C104 50 106 6 92 -40" fill="none" stroke="#4f9a53" strokeWidth={30} strokeLinecap="round" />
          <g {...line} fill="#5fb263">
            <ellipse cx={72} cy={-66} rx={11} ry={18} transform="rotate(-32 72 -66)" />
            <ellipse cx={92} cy={-74} rx={11} ry={20} />
            <ellipse cx={112} cy={-64} rx={11} ry={18} transform="rotate(32 112 -64)" />
            <circle cx={92} cy={-46} r={24} />
          </g>
        </g>
      ))}
      {/* Body, shaggy. */}
      <path d="M-66 98C-70 40 -44 22 0 22C44 22 70 40 66 98Z" fill="#4f9a53" {...line} />
      <path d="M-34 98l-8 -26l18 10l6 -24l18 22l18 -22l6 24l18 -10l-8 26Z" fill="#8a5a33" {...line} strokeWidth={4} />
      {/* Ears, horns, head. */}
      <g {...line}>
        <path d="M-56 -14L-98 -22L-62 12Z" fill="#5fb263" />
        <path d="M56 -14L98 -22L62 12Z" fill="#5fb263" />
        <path d="M-34 -52C-48 -70 -44 -88 -30 -96C-30 -80 -22 -72 -12 -62Z" fill="#f3e6c8" />
        <path d="M34 -52C48 -70 44 -88 30 -96C30 -80 22 -72 12 -62Z" fill="#f3e6c8" />
        <path d="M-60 0C-62 -44 -36 -64 0 -64C36 -64 62 -44 60 0C58 36 36 50 0 50C-36 50 -58 36 -60 0Z" fill="#6fc673" />
        <path d="M-10 -62c-6 -16 2 -26 10 -32c-2 12 8 16 12 30" fill="#7c3aed" />
      </g>
      <g {...line} strokeWidth={5}>
        <ellipse cx={-23} cy={-16} rx={16} ry={18} fill="#fff" />
        <ellipse cx={23} cy={-16} rx={16} ry={18} fill="#fff" />
        <path d="M-44 -38l34 10M44 -38l-34 10" fill="none" strokeWidth={9} />
        <path d="M-15 8C-15 -6 15 -6 15 8C15 18 -15 18 -15 8Z" fill="#4f9a53" />
        <path d="M-36 22C-18 16 18 16 36 22C28 44 -28 44 -36 22Z" fill="#7b1e2b" />
        <path d="M-26 34l4 -18l9 16ZM26 34l-4 -18l-9 16Z" fill="#fffbe9" strokeWidth={3.5} />
      </g>
      <circle cx={-20} cy={-13} r={7} fill={INK} />
      <circle cx={20} cy={-13} r={7} fill={INK} />
      <circle cx={-46} cy={16} r={4} fill="#4f9a53" />
      <circle cx={42} cy={10} r={5} fill="#4f9a53" />
    </g>
  );
}

/** The minigame's icon: a troll peering out from under a bridge. */
export function TrollBridgeIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <path d="M4 60C20 52 80 52 96 60V84Q96 97 83 97H17Q4 97 4 84Z" fill="#1f6fa5" />
      <g transform="translate(50 55) scale(0.4)">
        <TrollArt />
      </g>
      <path d="M4 82q7.7 -6 15.3 0t15.3 0t15.3 0t15.3 0t15.3 0t15.3 0V84Q96 97 83 97H17Q4 97 4 84Z" fill="#3a9bd9" />
      <path d="M16 90q5 -4 10 0t10 0M58 90q5 -4 10 0t10 0" fill="none" stroke="#bfe3f7" strokeWidth={3} strokeLinecap="round" />
      <g stroke={INK} strokeWidth={3} strokeLinejoin="round">
        <path d="M2 44C30 26 70 26 98 44V58C70 40 30 40 2 58Z" fill="#c98f56" transform="translate(0 -14)" />
        <path d="M22 21v14M40 16v14M60 16v14M78 21v14" strokeWidth={2.5} />
        <path d="M4 32V10M34 20V2M66 20V2M96 32V10" strokeWidth={5} strokeLinecap="round" />
        <path d="M4 14C24 2 76 2 96 14" fill="none" strokeWidth={4} transform="translate(0 -4)" />
      </g>
    </svg>
  );
}
