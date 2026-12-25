/** Webecke Quest's icon (a stand-in until its art lands): the Box on top of a mountain. */
export function QuestIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <rect width="48" height="48" rx="12" fill="#1e3a5f" />
      <path d="M4 42 22 14l8 12 4-5 10 21Z" fill="#a3b18a" />
      <path d="M22 14l-5 8 3-1 2 2 3-3 2 2Z" fill="#f8fafc" />
      <g transform="translate(14 2) scale(0.85)">
        <path d="M3 8 12 4l9 4v9l-9 4-9-4Z" fill="#c08a4f" />
        <path d="M3 8l9 4 9-4M12 12v9" fill="none" stroke="#8a5a2b" strokeWidth="1.2" />
        <path d="M7.5 6 16.5 10v3" fill="none" stroke="#e8d3a6" strokeWidth="2" />
      </g>
    </svg>
  );
}
