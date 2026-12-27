import { liveGame } from '../kits/live';

export const saucer = liveGame<{ out: string[] }>({
  id: 'saucer',
  name: 'Saucer Attack',
  how: 'To write.',
  controls: 'Stick',
  tips: ['One.', 'Two.'],
  sides: { shape: 'few', a: { one: 'UFO', many: 'UFOs', how: 'To write.' }, b: { one: 'Goat', many: 'Goats', how: 'To write.' } },
  min: 3,
  runMs: 60_000,
  onTime: 'b',
  hud: () => ({ out: [] }),
  parseHud: () => null,
});
