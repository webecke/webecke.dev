import { liveGame } from '../kits/live';

export const herd = liveGame<{ out: string[] }>({
  id: 'herd',
  name: 'Hiding in the Herd',
  how: 'To write.',
  controls: 'Stick',
  tips: ['One.', 'Two.'],
  sides: { shape: 'few', a: { one: 'Hunter', many: 'Hunters', how: 'To write.' }, b: { one: 'Sneak', many: 'Sneaks', how: 'To write.' } },
  min: 3,
  runMs: 75_000,
  onTime: 'a',
  hud: () => ({ out: [] }),
  parseHud: () => null,
});
