/**
 * Undertow's maps (what a map is made of, and how it works, is map.ts):
 * - **The Station**: nine rooms in a grid, the first map.
 * - **The Wreck**: a sunken liner snapped in two. The halves meet by only two crossings.
 * - **The Vents**: a mine spreading east from a round crater, by winding tunnels.
 *
 * To add one, write its `MapDef` and list it in `MAPS`: the host's picker, the pages and the
 * tests (every job, fix and pipe can be reached) follow. Ids of jobs and pipes are small
 * letters and dashes.
 */
import { GameMap, type MapDef } from './map';

export type MapId = 'station' | 'wreck' | 'vents';
/** What the host picks: a map, or one at random for each dive. */
export type MapChoice = MapId | 'random';

const STATION: MapDef<'station'> = {
  id: 'station',
  name: 'The Station',
  about: 'Nine rooms in a grid, joined by short corridors.',
  w: 46,
  h: 30,
  look: { sea: ['#04172a', '#020a14'], specks: '120, 220, 255', wall: ['#3d546b', '#2f4256'], face: ['#5b7791', '#3a5168'], hall: '#1b2733' },
  rooms: [
    { id: 'dome', name: 'Observation dome', x: 2, y: 2, w: 9, h: 7, tint: '#1d3f5e' },
    { id: 'sonar', name: 'Sonar', x: 17, y: 1, w: 11, h: 6, tint: '#173f45' },
    { id: 'lab', name: 'Lab', x: 34, y: 2, w: 10, h: 7, tint: '#2a3550' },
    { id: 'reactor', name: 'Reactor', x: 1, y: 12, w: 10, h: 8, tint: '#3d2b3a' },
    { id: 'moon', name: 'Moon pool', x: 16, y: 11, w: 13, h: 9, tint: '#1f3a52' },
    { id: 'galley', name: 'Galley', x: 34, y: 12, w: 10, h: 7, tint: '#3d3428' },
    { id: 'bunks', name: 'Bunks', x: 2, y: 23, w: 9, h: 6, tint: '#2e2f4a' },
    { id: 'pumps', name: 'Pumps', x: 17, y: 23, w: 11, h: 6, tint: '#273a3a' },
    { id: 'kelp', name: 'Kelp farm', x: 34, y: 22, w: 10, h: 7, tint: '#1f3d2c' },
  ],
  halls: [
    { x: 11, y: 4, w: 6, h: 2 }, // dome – sonar
    { x: 28, y: 3, w: 6, h: 2 }, // sonar – lab
    { x: 5, y: 9, w: 2, h: 3 }, // dome – reactor
    { x: 21, y: 7, w: 2, h: 4 }, // sonar – moon pool
    { x: 38, y: 9, w: 2, h: 3 }, // lab – galley
    { x: 11, y: 15, w: 5, h: 2 }, // reactor – moon pool
    { x: 29, y: 15, w: 5, h: 2 }, // moon pool – galley
    { x: 5, y: 20, w: 2, h: 3 }, // reactor – bunks
    { x: 21, y: 20, w: 2, h: 3 }, // moon pool – pumps
    { x: 38, y: 19, w: 2, h: 3 }, // galley – kelp farm
    { x: 11, y: 25, w: 6, h: 2 }, // bunks – pumps
    { x: 28, y: 25, w: 6, h: 2 }, // pumps – kelp farm
  ],
  furniture: [
    { kind: 'pool', x: 20, y: 14, w: 5, h: 3, tall: false },
    { kind: 'bell', x: 26, y: 13, w: 1, h: 1, tall: false },
    { kind: 'core', x: 4, y: 14, w: 3, h: 3, tall: true },
    { kind: 'scope', x: 5, y: 4, w: 3, h: 2, tall: false },
    { kind: 'dish', x: 21, y: 3, w: 3, h: 1, tall: false },
    { kind: 'bench', x: 36, y: 5, w: 6, h: 1, tall: false },
    { kind: 'table', x: 37, y: 14, w: 4, h: 2, tall: false },
    { kind: 'bed', x: 7, y: 24, w: 3, h: 1, tall: false },
    { kind: 'bed', x: 7, y: 27, w: 3, h: 1, tall: false },
    { kind: 'tank', x: 19, y: 24, w: 2, h: 2, tall: true },
    { kind: 'tank', x: 24, y: 24, w: 2, h: 2, tall: true },
    { kind: 'planter', x: 36, y: 24, w: 2, h: 3, tall: false },
    { kind: 'planter', x: 40, y: 24, w: 2, h: 3, tall: false },
  ],
  stations: [
    { id: 'glass', x: 6.5, y: 2.5, room: 'dome', name: 'Scrape the dome glass', game: 'barnacles' },
    { id: 'sonar', x: 22.5, y: 1.5, room: 'sonar', name: 'Calibrate the sonar', game: 'sonar' },
    { id: 'depth', x: 26.5, y: 1.5, room: 'sonar', name: 'Send the depth report', game: 'keypad' },
    { id: 'samples', x: 42.5, y: 2.5, room: 'lab', name: 'Log the samples', game: 'keypad' },
    { id: 'scope', x: 35.5, y: 7.5, room: 'lab', name: 'Rewire the microscope', game: 'cables' },
    { id: 'vent', x: 1.5, y: 13.5, room: 'reactor', name: 'Vent the reactor', game: 'pressure' },
    { id: 'core', x: 9.5, y: 18.5, room: 'reactor', name: 'Rewire the core', game: 'cables' },
    { id: 'log', x: 17.5, y: 11.5, room: 'moon', name: 'Sign the dive log', game: 'keypad' },
    { id: 'freezer', x: 42.5, y: 17.5, room: 'galley', name: 'Reset the freezer', game: 'breakers' },
    { id: 'lights', x: 2.5, y: 27.5, room: 'bunks', name: 'Fix the bunk lights', game: 'breakers' },
    { id: 'balance', x: 17.5, y: 27.5, room: 'pumps', name: 'Balance the pumps', game: 'pressure' },
    { id: 'filters', x: 42.5, y: 27.5, room: 'kelp', name: 'Clear the kelp filters', game: 'barnacles' },
    { id: 'ping', x: 34.5, y: 17.5, room: 'galley', name: 'Ping the fish finder', game: 'sonar' },
  ],
  fixes: [
    { id: 'fuse', x: 26.5, y: 23.5, room: 'pumps', name: 'Reset the fuse box', game: 'breakers' },
    { id: 'valve-west', x: 2.5, y: 7.5, room: 'dome', name: 'Close the west valve', game: 'valve' },
    { id: 'valve-east', x: 35.5, y: 27.5, room: 'kelp', name: 'Close the east valve', game: 'valve' },
  ],
  // Three loops.
  pipes: [
    { id: 'p-dome', x: 9.5, y: 7.5, room: 'dome', links: ['p-reactor', 'p-bunks'] },
    { id: 'p-reactor', x: 1.5, y: 18.5, room: 'reactor', links: ['p-dome', 'p-bunks'] },
    { id: 'p-bunks', x: 9.5, y: 23.5, room: 'bunks', links: ['p-dome', 'p-reactor'] },
    { id: 'p-sonar', x: 18.5, y: 5.5, room: 'sonar', links: ['p-moon', 'p-pumps'] },
    { id: 'p-moon', x: 27.5, y: 18.5, room: 'moon', links: ['p-sonar', 'p-pumps'] },
    { id: 'p-pumps', x: 26.5, y: 27.5, room: 'pumps', links: ['p-sonar', 'p-moon'] },
    { id: 'p-lab', x: 43.5, y: 7.5, room: 'lab', links: ['p-galley', 'p-kelp'] },
    { id: 'p-galley', x: 34.5, y: 12.5, room: 'galley', links: ['p-lab', 'p-kelp'] },
    { id: 'p-kelp', x: 43.5, y: 22.5, room: 'kelp', links: ['p-lab', 'p-galley'] },
  ],
  bell: { x: 26.5, y: 13.5 },
  gather: { x: 22.5, y: 15.5, rx: 4.1, ry: 2.7 },
};

const WRECK: MapDef<'wreck'> = {
  id: 'wreck',
  name: 'The Wreck',
  about: 'A liner snapped in two: a ballroom in one half, the bow in the other, and only two ways across.',
  w: 64,
  h: 26,
  look: { sea: ['#06242b', '#020d10'], specks: '150, 235, 210', wall: ['#6b4a3a', '#4a3329'], face: ['#93694f', '#5d4131'], hall: '#3a2c22' },
  // The two halves of the hull, torn where they came apart. The bow points east.
  // prettier-ignore
  shells: [
    [[0, 4], [10, 0], [38, 0], [36.5, 3], [39, 6], [33, 8], [35, 12], [31, 14], [34, 18], [33, 26], [6, 26], [0, 19]],
    [[37, 5], [41, 1], [59, 0], [64, 16.9], [58, 25], [40, 26], [37, 24], [38, 18], [36.5, 14], [38, 11]],
  ],
  rooms: [
    { id: 'engine', name: 'Engine room', x: 1, y: 5, w: 9, h: 12, tint: '#403026', more: [{ x: 10, y: 11, w: 4, h: 6 }] },
    { id: 'captain', name: 'Suite', x: 11, y: 1, w: 6, h: 4, tint: '#4a2f2a' },
    // With its stage at the top.
    { id: 'ballroom', name: 'Ballroom', x: 16, y: 7, w: 14, h: 10, tint: '#55283a', more: [{ x: 20, y: 4, w: 6, h: 3 }] },
    { id: 'radio', name: 'Radio room', x: 31, y: 2, w: 6, h: 4, tint: '#2f3a55' },
    { id: 'promenade', name: 'Deck', x: 38, y: 6, w: 4, h: 17, tint: '#4a4030' },
    { id: 'bridge', name: 'Bridge', x: 45, y: 3, w: 13, h: 6, tint: '#1f4350', more: [{ x: 49, y: 1, w: 5, h: 2 }] },
    // Narrowing to the tip of the bow.
    { id: 'anchor', name: 'Bow', x: 50, y: 12, w: 6, h: 10, tint: '#26443f', more: [{ x: 56, y: 13, w: 3, h: 8 }, { x: 59, y: 15, w: 3, h: 4 }] },
    { id: 'cargo', name: 'Cargo hold', x: 16, y: 20, w: 16, h: 5, tint: '#3d3a26' },
    { id: 'cabins', name: 'Cabins', x: 43, y: 20, w: 5, h: 5, tint: '#33304f' },
  ],
  halls: [
    { x: 10, y: 7, w: 6, h: 2 }, // engine room – ballroom, past the suite
    { x: 13, y: 5, w: 2, h: 2 }, // that – suite
    { x: 14, y: 13, w: 2, h: 2 }, // engine room – ballroom
    { x: 22, y: 17, w: 2, h: 3 }, // ballroom – cargo hold
    { x: 30, y: 9, w: 8, h: 2 }, // across the break: ballroom – deck
    { x: 34, y: 6, w: 2, h: 3 }, // that – radio room
    { x: 32, y: 21, w: 6, h: 2 }, // across the break: cargo hold – deck
    { x: 42, y: 6, w: 3, h: 2 }, // deck – bridge
    { x: 42, y: 16, w: 8, h: 2 }, // deck – bow
    { x: 42, y: 20, w: 1, h: 2 }, // deck – cabins
    { x: 53, y: 9, w: 2, h: 3 }, // bridge – bow
  ],
  furniture: [
    { kind: 'chandelier', x: 21, y: 11, w: 5, h: 3, tall: false },
    { kind: 'bell', x: 27, y: 8, w: 1, h: 1, tall: false },
    { kind: 'piano', x: 21, y: 4, w: 3, h: 2, tall: false },
    { kind: 'boiler', x: 3, y: 7, w: 3, h: 3, tall: true },
    { kind: 'boiler', x: 3, y: 12, w: 3, h: 3, tall: true },
    { kind: 'bed', x: 11, y: 2, w: 3, h: 1, tall: false },
    { kind: 'bench', x: 32, y: 3, w: 3, h: 1, tall: false },
    { kind: 'table', x: 39, y: 11, w: 2, h: 3, tall: false },
    { kind: 'wheel', x: 50, y: 3, w: 2, h: 2, tall: false },
    { kind: 'bench', x: 54, y: 5, w: 3, h: 1, tall: false },
    { kind: 'crate', x: 52, y: 15, w: 2, h: 2, tall: true },
    { kind: 'crate', x: 56, y: 18, w: 1, h: 1, tall: false },
    { kind: 'crate', x: 18, y: 21, w: 2, h: 2, tall: true },
    { kind: 'crate', x: 26, y: 22, w: 2, h: 2, tall: true },
    { kind: 'crate', x: 29, y: 21, w: 1, h: 1, tall: false },
    { kind: 'bed', x: 44, y: 23, w: 3, h: 1, tall: false },
  ],
  stations: [
    { id: 'portholes', x: 15.5, y: 1.5, room: 'captain', name: 'Scrape the portholes', game: 'barnacles' },
    { id: 'safe', x: 11.5, y: 4.5, room: 'captain', name: 'Open the captain’s safe', game: 'keypad' },
    { id: 'course', x: 51.5, y: 1.5, room: 'bridge', name: 'Sound the sea floor', game: 'sonar' },
    { id: 'helm', x: 57.5, y: 7.5, room: 'bridge', name: 'Rewire the helm', game: 'cables' },
    { id: 'distress', x: 31.5, y: 5.5, room: 'radio', name: 'Send a distress call', game: 'keypad' },
    { id: 'antenna', x: 36.5, y: 2.5, room: 'radio', name: 'Rewire the antenna', game: 'cables' },
    { id: 'shaft', x: 1.5, y: 5.5, room: 'engine', name: 'Clear the propeller shaft', game: 'barnacles' },
    { id: 'steam', x: 1.5, y: 11.5, room: 'engine', name: 'Let off the steam', game: 'pressure' },
    { id: 'oil', x: 13.5, y: 16.5, room: 'engine', name: 'Check the oil pressure', game: 'pressure' },
    { id: 'lamps', x: 29.5, y: 13.5, room: 'ballroom', name: 'Fix the ballroom lamps', game: 'breakers' },
    { id: 'floodlights', x: 41.5, y: 9.5, room: 'promenade', name: 'Reset the floodlights', game: 'breakers' },
    { id: 'chain', x: 61.5, y: 16.5, room: 'anchor', name: 'Scrape the anchor chain', game: 'barnacles' },
    { id: 'manifest', x: 16.5, y: 24.5, room: 'cargo', name: 'Check the cargo list', game: 'keypad' },
    { id: 'heater', x: 47.5, y: 20.5, room: 'cabins', name: 'Reset the cabin heater', game: 'breakers' },
  ],
  fixes: [
    { id: 'fuse', x: 31.5, y: 24.5, room: 'cargo', name: 'Reset the fuse box', game: 'breakers' },
    { id: 'valve-west', x: 1.5, y: 16.5, room: 'engine', name: 'Close the west valve', game: 'valve' },
    { id: 'valve-east', x: 55.5, y: 21.5, room: 'anchor', name: 'Close the east valve', game: 'valve' },
  ],
  pipes: [
    { id: 'p-engine', x: 9.5, y: 5.5, room: 'engine', links: ['p-captain', 'p-cargo'] },
    { id: 'p-captain', x: 16.5, y: 3.5, room: 'captain', links: ['p-engine', 'p-cargo'] },
    { id: 'p-cargo', x: 16.5, y: 20.5, room: 'cargo', links: ['p-engine', 'p-captain'] },
    { id: 'p-ballroom', x: 29.5, y: 16.5, room: 'ballroom', links: ['p-radio', 'p-promenade'] },
    { id: 'p-radio', x: 33.5, y: 5.5, room: 'radio', links: ['p-ballroom', 'p-promenade'] },
    { id: 'p-promenade', x: 38.5, y: 18.5, room: 'promenade', links: ['p-ballroom', 'p-radio'] },
    { id: 'p-bridge', x: 45.5, y: 3.5, room: 'bridge', links: ['p-anchor', 'p-cabins'] },
    { id: 'p-anchor', x: 50.5, y: 20.5, room: 'anchor', links: ['p-bridge', 'p-cabins'] },
    { id: 'p-cabins', x: 43.5, y: 22.5, room: 'cabins', links: ['p-bridge', 'p-anchor'] },
  ],
  bell: { x: 27.5, y: 8.5 },
  gather: { x: 23.5, y: 12.5, rx: 4.4, ry: 2.7 },
};

const VENTS: MapDef<'vents'> = {
  id: 'vents',
  name: 'The Vents',
  about: 'A mine dug out from a round crater: winding tunnels, odd-shaped caves, and a long way round.',
  w: 52,
  h: 32,
  look: { sea: ['#24101a', '#0c0409'], specks: '255, 150, 90', wall: ['#574a56', '#3a3039'], face: ['#7d6a74', '#4b3f49'], hall: '#2d2429' },
  rooms: [
    // Round, as near as tiles get.
    { id: 'crater', name: 'Crater', x: 9, y: 8, w: 11, h: 15, tint: '#3e1d1a', more: [{ x: 7, y: 10, w: 15, h: 11 }, { x: 11, y: 7, w: 7, h: 17 }] },
    { id: 'lookout', name: 'Lookout', x: 1, y: 2, w: 6, h: 5, tint: '#2b3558' },
    { id: 'heat', name: 'Heat plant', x: 1, y: 26, w: 13, h: 5, tint: '#55271c' },
    { id: 'drill', name: 'Drill shaft', x: 28, y: 1, w: 8, h: 11, tint: '#4a3a1c' },
    // A cross.
    { id: 'worms', name: 'Worm garden', x: 39, y: 4, w: 12, h: 4, tint: '#4b2440', more: [{ x: 43, y: 1, w: 4, h: 10 }] },
    { id: 'sick', name: 'Sick bay', x: 24, y: 18, w: 7, h: 4, tint: '#28504a' },
    { id: 'bay', name: 'Sub bay', x: 36, y: 13, w: 15, h: 10, tint: '#1c4450' },
    { id: 'ore', name: 'Ore store', x: 24, y: 25, w: 18, h: 4, tint: '#333a33', more: [{ x: 24, y: 29, w: 6, h: 2 }] },
    { id: 'quarters', name: 'Quarters', x: 46, y: 26, w: 5, h: 5, tint: '#352f52' },
  ],
  halls: [
    { x: 3, y: 7, w: 2, h: 5 }, // lookout – crater, round a corner
    { x: 5, y: 10, w: 2, h: 2 },
    { x: 12, y: 24, w: 2, h: 2 }, // crater – heat plant
    { x: 14, y: 3, w: 2, h: 4 }, // the north tunnel: crater – drill shaft
    { x: 16, y: 3, w: 12, h: 2 },
    { x: 22, y: 14, w: 14, h: 2 }, // the main tunnel: crater – sub bay
    { x: 26, y: 16, w: 2, h: 2 }, // that – sick bay
    { x: 31, y: 12, w: 2, h: 2 }, // that – drill shaft
    { x: 36, y: 5, w: 3, h: 2 }, // drill shaft – worm garden
    { x: 44, y: 11, w: 2, h: 2 }, // worm garden – sub bay
    { x: 14, y: 27, w: 10, h: 2 }, // the south tunnel: heat plant – ore store
    { x: 39, y: 23, w: 2, h: 2 }, // sub bay – ore store
    { x: 47, y: 23, w: 2, h: 3 }, // sub bay – quarters
    { x: 42, y: 27, w: 4, h: 2 }, // ore store – quarters
  ],
  furniture: [
    { kind: 'vent', x: 13, y: 14, w: 3, h: 3, tall: true },
    { kind: 'vent', x: 8, y: 13, w: 2, h: 2, tall: true },
    { kind: 'vent', x: 16, y: 20, w: 2, h: 2, tall: true },
    { kind: 'bell', x: 18, y: 11, w: 1, h: 1, tall: false },
    { kind: 'scope', x: 3, y: 3, w: 2, h: 1, tall: false },
    { kind: 'boiler', x: 4, y: 27, w: 2, h: 2, tall: true },
    { kind: 'boiler', x: 8, y: 28, w: 2, h: 2, tall: true },
    { kind: 'drill', x: 31, y: 4, w: 3, h: 3, tall: true },
    { kind: 'crate', x: 29, y: 9, w: 2, h: 2, tall: true },
    { kind: 'planter', x: 41, y: 5, w: 2, h: 2, tall: false },
    { kind: 'planter', x: 47, y: 5, w: 2, h: 2, tall: false },
    { kind: 'sub', x: 40, y: 16, w: 6, h: 3, tall: false },
    { kind: 'crate', x: 48, y: 20, w: 2, h: 2, tall: true },
    { kind: 'bed', x: 25, y: 19, w: 3, h: 1, tall: false },
    { kind: 'crate', x: 28, y: 26, w: 2, h: 2, tall: true },
    { kind: 'crate', x: 34, y: 26, w: 2, h: 2, tall: true },
    { kind: 'bed', x: 47, y: 29, w: 3, h: 1, tall: false },
  ],
  stations: [
    { id: 'glass', x: 1.5, y: 2.5, room: 'lookout', name: 'Wipe the lookout glass', game: 'barnacles' },
    { id: 'quakes', x: 6.5, y: 5.5, room: 'lookout', name: 'Listen for quakes', game: 'sonar' },
    { id: 'crust', x: 10.5, y: 21.5, room: 'crater', name: 'Chip the vent crust', game: 'barnacles' },
    { id: 'heat', x: 1.5, y: 30.5, room: 'heat', name: 'Balance the heat', game: 'pressure' },
    { id: 'turbine', x: 10.5, y: 26.5, room: 'heat', name: 'Restart the turbine', game: 'breakers' },
    { id: 'motor', x: 34.5, y: 1.5, room: 'drill', name: 'Rewire the drill', game: 'cables' },
    { id: 'coolant', x: 28.5, y: 11.5, room: 'drill', name: 'Cool the drill bit', game: 'pressure' },
    { id: 'worms', x: 44.5, y: 1.5, room: 'worms', name: 'Count the tube worms', game: 'keypad' },
    { id: 'sub', x: 36.5, y: 21.5, room: 'bay', name: 'Rewire the sub', game: 'cables' },
    { id: 'oxygen', x: 30.5, y: 20.5, room: 'sick', name: 'Log the oxygen', game: 'keypad' },
    { id: 'scan', x: 24.5, y: 21.5, room: 'sick', name: 'Run a body scan', game: 'sonar' },
    { id: 'showers', x: 50.5, y: 26.5, room: 'quarters', name: 'Fix the hot showers', game: 'breakers' },
    { id: 'ore', x: 24.5, y: 30.5, room: 'ore', name: 'Weigh the ore', game: 'keypad' },
  ],
  fixes: [
    { id: 'fuse', x: 50.5, y: 7.5, room: 'worms', name: 'Reset the fuse box', game: 'breakers' },
    { id: 'valve-west', x: 1.5, y: 26.5, room: 'heat', name: 'Close the west valve', game: 'valve' },
    { id: 'valve-east', x: 46.5, y: 30.5, room: 'quarters', name: 'Close the east valve', game: 'valve' },
  ],
  pipes: [
    { id: 'p-lookout', x: 5.5, y: 2.5, room: 'lookout', links: ['p-crater', 'p-heat'] },
    { id: 'p-crater', x: 20.5, y: 19.5, room: 'crater', links: ['p-lookout', 'p-heat'] },
    { id: 'p-heat', x: 6.5, y: 30.5, room: 'heat', links: ['p-lookout', 'p-crater'] },
    { id: 'p-drill', x: 28.5, y: 1.5, room: 'drill', links: ['p-sick', 'p-ore'] },
    { id: 'p-sick', x: 29.5, y: 18.5, room: 'sick', links: ['p-drill', 'p-ore'] },
    { id: 'p-ore', x: 41.5, y: 25.5, room: 'ore', links: ['p-drill', 'p-sick'] },
    { id: 'p-worms', x: 39.5, y: 4.5, room: 'worms', links: ['p-bay', 'p-quarters'] },
    { id: 'p-bay', x: 50.5, y: 13.5, room: 'bay', links: ['p-worms', 'p-quarters'] },
    { id: 'p-quarters', x: 50.5, y: 30.5, room: 'quarters', links: ['p-worms', 'p-bay'] },
  ],
  bell: { x: 18.5, y: 11.5 },
  gather: { x: 14.5, y: 15.5, rx: 4.2, ry: 3.6 },
};

export const MAPS: Record<MapId, GameMap<MapId>> = {
  station: new GameMap<MapId>(STATION),
  wreck: new GameMap<MapId>(WRECK),
  vents: new GameMap<MapId>(VENTS),
};
export const MAP_IDS = Object.keys(MAPS) as MapId[];

/** A map by its id. A dive that began before there was a choice has none: it's on the Station. */
export const mapOf = (id: MapId | undefined): GameMap<MapId> => MAPS[id ?? 'station'] ?? MAPS.station;
