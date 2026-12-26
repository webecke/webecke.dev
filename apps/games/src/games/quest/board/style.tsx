/**
 * The board's motion: drifting clouds, the waterfall, the glow on spaces you can land
 * on; on the isles the swell, the ship bobbing in its wake and the volcano's smoke; on the
 * station twinkling stars, blinking lights, the reactor's spin and the lab's bubbles; at a
 * fork, dots marching down each way's arrow and its badge pulsing; the step count's tick. All
 * of it stops for people who reduce motion.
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
.qb-swell{animation:qb-swell 6s ease-in-out infinite alternate}
@keyframes qb-swell{from{transform:translateX(-6px)}to{transform:translateX(6px)}}
.qb-bob{animation:qb-bob 2.8s ease-in-out infinite}
@keyframes qb-bob{0%,100%{transform:translateY(0) rotate(0)}50%{transform:translateY(-4px) rotate(-1.5deg)}}
.qb-wake{animation:qb-wake 2.2s linear infinite}
@keyframes qb-wake{0%,100%{opacity:.9}50%{opacity:.55}}
.qb-smoke{animation:qb-smoke 5s ease-in-out infinite alternate}
@keyframes qb-smoke{from{transform:translate(0,4px)}to{transform:translate(10px,-6px)}}
.qb-twinkle{animation:qb-twinkle 3.2s ease-in-out infinite}
@keyframes qb-twinkle{0%,100%{opacity:.25}50%{opacity:1}}
.qb-blink{animation:qb-blink 1.8s steps(2,jump-none) infinite}
@keyframes qb-blink{0%{opacity:1}100%{opacity:.25}}
.qb-spin{animation:qb-spin 9s linear infinite}
@keyframes qb-spin{to{transform:rotate(360deg)}}
.qb-bubble{animation:qb-bubble 2.4s ease-in infinite}
.qb-march{animation:qb-march 0.9s linear infinite}
@keyframes qb-march{to{stroke-dashoffset:-26.1}}
.qb-pulse{transform-box:fill-box;transform-origin:center;animation:qb-pulse 1.6s ease-in-out infinite}
@keyframes qb-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.08)}}
.qb-tick{transform-box:fill-box;transform-origin:center;animation:qb-tick .35s ease-out}
@keyframes qb-tick{from{transform:scale(1.35)}}
@keyframes qb-bubble{from{transform:translateY(0);opacity:.9}to{transform:translateY(-14px);opacity:0}}
@media (prefers-reduced-motion:reduce){.qb-cloud,.qb-fall,.qb-ring,.qb-glow,.qb-swell,.qb-bob,.qb-wake,.qb-smoke,.qb-twinkle,.qb-blink,.qb-spin,.qb-bubble,.qb-march,.qb-pulse,.qb-tick{animation:none}}
`;

export function BoardStyle() {
  return <style>{CSS}</style>;
}
