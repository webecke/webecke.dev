/** Bannerfall's icon and its troops' pictures for cards and pickers. Shapes only. */
import { cn } from '@webecke/ui';
import type { TroopId } from '../../../shared/bannerfall/troops';

/** The icon: a blue keep's tower and a red one's, banners crossed over a bridge between them. */
export function BannerfallIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#86c25f" />
      <path d="M0 0H512V170Q256 250 0 170Z" fill="#7a9fd8" />
      <path d="M220 512L240 250H272L292 512Z" fill="#dcc48e" />
      <rect x="70" y="250" width="130" height="200" fill="#b1ab9f" />
      <rect x="70" y="232" width="26" height="26" fill="#b1ab9f" />
      <rect x="122" y="232" width="26" height="26" fill="#b1ab9f" />
      <rect x="174" y="232" width="26" height="26" fill="#b1ab9f" />
      <path d="M112 450V380a23 23 0 0 1 46 0V450Z" fill="#5a4428" />
      <rect x="312" y="250" width="130" height="200" fill="#b1ab9f" />
      <rect x="312" y="232" width="26" height="26" fill="#b1ab9f" />
      <rect x="364" y="232" width="26" height="26" fill="#b1ab9f" />
      <rect x="416" y="232" width="26" height="26" fill="#b1ab9f" />
      <path d="M354 450V380a23 23 0 0 1 46 0V450Z" fill="#5a4428" />
      <rect x="128" y="70" width="14" height="190" fill="#5b4630" transform="rotate(-24 135 165)" />
      <rect x="370" y="70" width="14" height="190" fill="#5b4630" transform="rotate(24 377 165)" />
      <path d="M150 76L262 110L156 150Z" fill="#2f6fdc" transform="rotate(-24 135 165)" />
      <path d="M362 76L250 110L356 150Z" fill="#d6453a" transform="rotate(24 377 165)" />
      <circle cx="256" cy="84" r="34" fill="#f2d16b" />
    </svg>
  );
}

const BODY: Record<TroopId, string> = {
  squire: '',
  archer: '',
  pikeman: '',
  knight: '',
  friar: '#7a5b3a',
  sapper: '',
  shieldbearer: '',
  barricade: '',
  mangonel: '',
  ram: '',
  champion: '',
};

/** A troop's picture, in its side's color: for cards and the loadout picker. */
export function TroopArt({ troop, color = '#2f6fdc', className }: { troop: TroopId; color?: string; className?: string }) {
  const body = BODY[troop] || color;
  if (troop === 'barricade') {
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden>
        <rect x="5" y="22" width="30" height="4" rx="1" fill="#7a5130" />
        <path d="M8 34L16 12M16 34L8 12M18 34L26 12M26 34L18 12M28 34L36 12M36 34L28 12" stroke="#9a6a3c" strokeWidth="3" strokeLinecap="round" />
        <path d="M16 12l-1-3M8 12l-1-3M26 12l-1-3M18 12l-1-3M36 12l-1-3M28 12l-1-3" stroke="#d9c39a" strokeWidth="2" strokeLinecap="round" />
        <rect x="17" y="20" width="6" height="8" fill={color} />
      </svg>
    );
  }
  if (troop === 'ram') {
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden>
        <path d="M6 24L14 10H30L36 24Z" fill="#7a5130" />
        <path d="M10 18H33" stroke="#5e3c22" strokeWidth="1.5" />
        <rect x="2" y="21" width="30" height="5" rx="2.5" fill="#9a6a3c" />
        <circle cx="4" cy="23.5" r="3.6" fill="#6b6560" />
        <rect x="8" y="26" width="26" height="4" fill="#6a4628" />
        <circle cx="12" cy="32" r="4" fill="#3a2a1a" />
        <circle cx="28" cy="32" r="4" fill="#3a2a1a" />
        <path d="M20 10V5L27 7.5L20 10Z" fill={color} />
      </svg>
    );
  }
  if (troop === 'mangonel') {
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden>
        <rect x="6" y="24" width="28" height="7" rx="1" fill="#8a5a32" />
        <circle cx="11" cy="32" r="4" fill="#3a2a1a" />
        <circle cx="29" cy="32" r="4" fill="#3a2a1a" />
        <line x1="14" y1="24" x2="30" y2="8" stroke="#6a4224" strokeWidth="3" strokeLinecap="round" />
        <circle cx="30" cy="8" r="4" fill="#6b6560" />
        <rect x="6" y="20" width="7" height="4" fill={color} />
      </svg>
    );
  }
  const mounted = troop === 'knight';
  const lift = mounted ? -6 : 0;
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      {mounted && (
        <g>
          <ellipse cx="20" cy="29" rx="12" ry="6" fill="#7a5434" />
          <ellipse cx="32" cy="23" rx="4" ry="6" fill="#7a5434" transform="rotate(30 32 23)" />
          <rect x="10" y="30" width="3" height="8" fill="#6a4628" />
          <rect x="26" y="30" width="3" height="8" fill="#6a4628" />
          <rect x="12" y="24" width="14" height="4" fill={color} />
        </g>
      )}
      <g transform={`translate(0 ${lift})`}>
        <path d="M14 36L15.5 22H24.5L26 36Z" fill={body} />
        {troop !== 'friar' && <rect x="15" y="27" width="10" height="2.5" fill="rgba(0,0,0,0.25)" />}
        <circle cx="20" cy="17" r="5" fill="#f1c9a0" />
        {(troop === 'squire' || troop === 'pikeman' || troop === 'knight' || troop === 'champion') && <path d="M14.4 17a5.6 5.6 0 0 1 11.2 0Z" fill={troop === 'champion' ? '#d9b54a' : '#b9bfc8'} />}
        {(troop === 'knight' || troop === 'champion') && <rect x="14.4" y="16" width="11.2" height="4" fill={troop === 'champion' ? '#d9b54a' : '#b9bfc8'} />}
        {(troop === 'knight' || troop === 'champion') && <rect x="20" y="17" width="5" height="1.4" fill="#333" />}
        {troop === 'archer' && <path d="M14 18L20 9L26 18Z" fill="#3f6b3a" />}
        {troop === 'friar' && <path d="M14.2 18a5.8 5.8 0 0 1 11.6 0L24 15H16Z" fill="#5e432a" />}
        {troop === 'sapper' && <path d="M14.4 17a5.6 5.6 0 0 1 11.2 0Z" fill="#4a4a4a" />}
        {(troop === 'squire' || troop === 'knight') && (
          <g>
            <line x1="25" y1="26" x2="34" y2="14" stroke="#d7dbe0" strokeWidth="2.4" strokeLinecap="round" />
            <ellipse cx="14" cy="27" rx="4" ry="5.5" fill={troop === 'knight' ? '#ffffff' : '#e8e2d2'} stroke={color} strokeWidth="1.5" />
          </g>
        )}
        {troop === 'champion' && (
          <g>
            <line x1="24" y1="27" x2="35" y2="10" stroke="#cfd4da" strokeWidth="3" strokeLinecap="round" />
            <ellipse cx="35" cy="10" rx="4.5" ry="2.6" fill="#cfd4da" transform="rotate(-50 35 10)" />
          </g>
        )}
        {troop === 'pikeman' && (
          <g>
            <line x1="12" y1="34" x2="36" y2="4" stroke="#8a6a44" strokeWidth="2" strokeLinecap="round" />
            <path d="M36 4l-4 1 2 2.5Z" fill="#d7dbe0" stroke="#d7dbe0" strokeWidth="2" />
          </g>
        )}
        {troop === 'archer' && <path d="M25 18a9 9 0 0 1 0 14" fill="none" stroke="#7a4f28" strokeWidth="2" />}
        {troop === 'friar' && (
          <g>
            <line x1="28" y1="36" x2="28" y2="12" stroke="#7a5b3a" strokeWidth="2" />
            <circle cx="28" cy="11" r="3" fill="#ffe08a" />
          </g>
        )}
        {troop === 'shieldbearer' && (
          <g>
            <path d="M14.4 17a5.6 5.6 0 0 1 11.2 0Z" fill="#9aa0a8" />
            <path d="M6 18H18V30Q12 37 6 30Z" fill={color} stroke="#e8e2d2" strokeWidth="1.6" />
            <path d="M12 20V33M7.5 25H16.5" stroke="#e8e2d2" strokeWidth="1.4" />
            <line x1="25" y1="27" x2="31" y2="18" stroke="#d7dbe0" strokeWidth="2" strokeLinecap="round" />
          </g>
        )}
        {troop === 'sapper' && (
          <g>
            <ellipse cx="12" cy="26" rx="5.5" ry="6.5" fill="#3b2a1c" />
            <rect x="7" y="23" width="10" height="1.6" fill="#6b4a2a" />
            <path d="M12 19.5L15 15" stroke="#e9b84a" strokeWidth="1.3" />
            <circle cx="15.3" cy="14.5" r="1.6" fill="#ffd34d" />
          </g>
        )}
      </g>
    </svg>
  );
}

/** The catapult's picture, for its button. */
export function CatapultArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <rect x="6" y="27" width="28" height="5" rx="1" fill="#8a5a32" />
      <path d="M12 27L18 14L24 27" fill="none" stroke="#6a4224" strokeWidth="3" />
      <line x1="10" y1="22" x2="32" y2="10" stroke="#6a4224" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="32" cy="9" r="5" fill="#6b6560" />
    </svg>
  );
}

/** The rally horn's picture, for its button. */
export function HornArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <path d="M8 24C14 24 22 20 30 10L33 30C24 26 16 28 10 30Z" fill="#e0b24a" />
      <ellipse cx="31.5" cy="20" rx="3" ry="10" fill="#c58f2a" />
      <rect x="5" y="23" width="6" height="8" rx="2" fill="#8a5a32" />
      <path d="M34 8l4-3M35 20h5M34 32l4 3" stroke="#ffd34d" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
