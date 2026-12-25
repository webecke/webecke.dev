/**
 * The board's motion: drifting clouds, the waterfall, the glow on spaces you can land
 * on. All of it stops for people who reduce motion.
 */
const CSS = `
.qb-cloud{animation:qb-drift 70s ease-in-out infinite alternate}
.qb-cloud.qb-slow{animation-duration:95s;animation-delay:-30s}
.qb-cloud.qb-slower{animation-duration:120s;animation-delay:-60s}
@keyframes qb-drift{from{transform:translateX(-36px)}to{transform:translateX(44px)}}
.qb-fall{animation:qb-fall 1.4s linear infinite}
@keyframes qb-fall{to{stroke-dashoffset:-48}}
.qb-ring{transform-box:fill-box;transform-origin:center;animation:qb-ring 1.6s ease-in-out infinite}
@keyframes qb-ring{0%,100%{transform:scale(.94);opacity:1}50%{transform:scale(1.1);opacity:.45}}
.qb-glow{animation:qb-glow 1.6s ease-in-out infinite}
@keyframes qb-glow{0%,100%{opacity:.75}50%{opacity:1}}
@media (prefers-reduced-motion:reduce){.qb-cloud,.qb-fall,.qb-ring,.qb-glow{animation:none}}
`;

export function BoardStyle() {
  return <style>{CSS}</style>;
}
