/** Marble Jar's art: the jar of marbles, the pond, the sky and the tray of cookies, the cloth that covers them, and the icon. */
import { useId } from 'react';
import { JAR_H, JAR_R, JAR_W, type JarKind, type JarPicture } from '../../../../shared/quest/minigames/marblejar';

const INK = '#1f2333';
const COLORS = ['#e5484d', '#f5a524', '#2f9e5b', '#2f7de1', '#8e4ec6', '#14b8c4'];

function Marble({ x, y, look }: { x: number; y: number; look: number }) {
  const c = COLORS[look % COLORS.length]!;
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={JAR_R - 1.5} fill={c} stroke={INK} strokeWidth={3} />
      <path d="M-15 6Q-4 -10 15 -4Q4 8 -8 16Z" fill="#fff" opacity={0.4} />
      <circle cx={-8} cy={-10} r={5} fill="#fff" opacity={0.85} />
    </g>
  );
}

function Duck({ x, y, look }: { x: number; y: number; look: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${look % 2 ? 1 : -1} 1)`} stroke={INK} strokeWidth={2.6} strokeLinejoin="round">
      <ellipse cx={0} cy={15} rx={24} ry={5} fill="#d4f0fb" stroke="none" />
      <path d="M-23 -1Q-20 16 0 16Q19 16 19 3Q19 -3 8 -3Q-8 -2 -23 -1Z" fill="#ffd23f" />
      <circle cx={10} cy={-10} r={10.5} fill="#ffd23f" />
      <path d="M19 -12L25 -8L18 -5Z" fill="#f57c1f" />
      <circle cx={12} cy={-12} r={2} fill={INK} stroke="none" />
      <path d="M-12 4Q-3 11 6 4" fill="none" />
    </g>
  );
}

function Balloon({ x, y, look }: { x: number; y: number; look: number }) {
  return (
    <g transform={`translate(${x} ${y})`} stroke={INK} strokeWidth={2.6} strokeLinejoin="round">
      <path d="M0 17Q5 20 0 25" fill="none" />
      <path d="M-4 19L4 19L0 13Z" fill={COLORS[look % COLORS.length]} />
      <ellipse cx={0} cy={-5} rx={17} ry={20} fill={COLORS[look % COLORS.length]} />
      <ellipse cx={-6} cy={-12} rx={3.5} ry={5.5} fill="#fff" opacity={0.75} stroke="none" />
    </g>
  );
}

function Cookie({ x, y, look }: { x: number; y: number; look: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${look * 60})`}>
      <circle r={JAR_R - 2} fill={look % 2 ? '#d99a52' : '#c98442'} stroke={INK} strokeWidth={3} />
      {[
        [-9, -8],
        [8, -11],
        [2, 2],
        [-10, 9],
        [11, 8],
      ].map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r={3.8} fill="#4a2817" />
      ))}
    </g>
  );
}

const THINGS = { marbles: Marble, ducks: Duck, balloons: Balloon, cookies: Cookie };
/** What's round the picture, to the edges of the stage. */
export const BACKDROP: Record<JarKind, string> = { marbles: '#33406b', ducks: '#2f8fbf', balloons: '#5aa9e0', cookies: '#6b4a3a' };

function Back({ kind }: { kind: JarKind }) {
  if (kind === 'marbles')
    return (
      <>
        <rect x={-JAR_W} y={600} width={3 * JAR_W} height={900} fill="#7a5233" />
        <rect x={-JAR_W} y={600} width={3 * JAR_W} height={6} fill="#a06f45" />
        <path d="M262 26H738V62Q768 78 768 118V572Q768 612 728 612H272Q232 612 232 572V118Q232 78 262 62Z" fill="#dbeeff" fillOpacity={0.24} stroke="#e8f4ff" strokeWidth={8} strokeLinejoin="round" />
      </>
    );
  if (kind === 'ducks')
    return (
      <g stroke="#7cc6e6" strokeWidth={5} strokeLinecap="round" fill="none" opacity={0.5}>
        {Array.from({ length: 18 }, (_, i) => (
          <path key={i} d={`M${40 + ((i * 337) % 880)} ${50 + ((i * 149) % 560)}q16 -11 32 0t32 0`} />
        ))}
      </g>
    );
  if (kind === 'balloons')
    return (
      <g fill="#fff" opacity={0.3}>
        {[
          [180, 160, 1],
          [760, 120, 1.3],
          [500, 420, 1.5],
          [120, 520, 1.1],
          [860, 540, 1],
        ].map(([x, y, s], i) => (
          <path key={i} transform={`translate(${x} ${y}) scale(${s})`} d="M-70 20a26 26 0 0 1 14 -46a40 40 0 0 1 74 -8a30 30 0 0 1 48 54Z" />
        ))}
      </g>
    );
  return <rect x={8} y={8} width={JAR_W - 16} height={JAR_H - 16} rx={36} fill="#aeb8c4" stroke="#8793a3" strokeWidth={12} />;
}

/** The picture everyone's counting. */
export function JarScene({ picture, className }: { picture: JarPicture; className?: string }) {
  const Thing = THINGS[picture.kind];
  return (
    <svg viewBox={`0 0 ${JAR_W} ${JAR_H}`} className={className} style={{ background: BACKDROP[picture.kind], overflow: 'visible' }} role="img" aria-label={`Some ${picture.kind}. How many?`}>
      <Back kind={picture.kind} />
      {picture.at.map(([x, y, look], i) => (
        <Thing key={i} x={x} y={y} look={look} />
      ))}
      {picture.kind === 'marbles' && <path d="M264 130V540" stroke="#fff" strokeWidth={14} strokeLinecap="round" opacity={0.35} />}
    </svg>
  );
}

/** A cloth over it, once time to look is up. */
export function CoveredScene({ kind, className }: { kind: JarKind; className?: string }) {
  const id = useId();
  return (
    <svg viewBox={`0 0 ${JAR_W} ${JAR_H}`} className={className} style={{ background: BACKDROP[kind], overflow: 'visible' }} aria-hidden>
      <defs>
        <pattern id={id} width={80} height={80} patternUnits="userSpaceOnUse">
          <rect width={80} height={80} fill="#fbeee0" />
          <rect width={40} height={80} fill="#d6455d" opacity={0.5} />
          <rect width={80} height={40} fill="#d6455d" opacity={0.5} />
        </pattern>
      </defs>
      <Back kind={kind} />
      <path
        d={kind === 'marbles' ? 'M205 12Q500 -30 795 12Q830 340 850 622Q780 600 715 624T585 622T455 624T325 622T150 622Q170 340 205 12Z' : 'M30 24Q500 -4 970 24Q986 320 976 616Q900 596 820 618T660 616T500 618T340 616T180 618T24 616Q14 320 30 24Z'}
        fill={`url(#${id})`}
        stroke={INK}
        strokeWidth={6}
        strokeLinejoin="round"
      />
      <circle cx={500} cy={330} r={125} fill="#fff" stroke={INK} strokeWidth={6} />
      <path d="M458 298Q458 250 502 250Q546 250 546 292Q546 318 520 332Q502 342 502 366" fill="none" stroke={INK} strokeWidth={24} strokeLinecap="round" />
      <circle cx={502} cy={408} r={15} fill={INK} />
    </svg>
  );
}

/** The icon: a jar of marbles, and a sharp eye on it. */
export function MarbleJarIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <rect width={100} height={100} rx={18} fill="#2563eb" />
      <path d="M30 14H70V22Q80 26 80 36V80Q80 90 70 90H30Q20 90 20 80V36Q20 26 30 22Z" fill="#dbeeff" fillOpacity={0.4} stroke="#fff" strokeWidth={4} strokeLinejoin="round" />
      {[
        [32, 78],
        [50, 78],
        [68, 78],
        [41, 62],
        [59, 62],
        [32, 46],
        [50, 46],
        [68, 46],
      ].map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r={8.4} fill={COLORS[(i * 5) % 6]} stroke={INK} strokeWidth={2} />
          <circle cx={x! - 2.6} cy={y! - 3} r={1.9} fill="#fff" />
        </g>
      ))}
      <rect x={27} y={8} width={46} height={9} rx={3} fill="#f5a524" stroke={INK} strokeWidth={2.5} />
    </svg>
  );
}
