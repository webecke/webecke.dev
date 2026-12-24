/**
 * Undertow's maps (what a map is made of, and how it works, is map.ts):
 * - **The Station**: nine rooms in a grid, the first map.
 * - **The Wreck**: a sunken liner. Two long decks you can see down, and every room behind a door.
 * - **The Vents**: a mine around hot vents. One ring corridor, a sub bay in the middle, and
 *   back ways between some of the outer rooms.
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
  about: 'A sunken liner: two long decks, and every room behind a door.',
  w: 57,
  h: 27,
  look: { sea: ['#06242b', '#020d10'], specks: '150, 235, 210', wall: ['#6b4a3a', '#4a3329'], face: ['#93694f', '#5d4131'], hall: '#3a2c22' },
  // The liner's hull, bow to the east.
  // prettier-ignore
  shell: [[3, 0], [47, 0], [53, 8], [57, 13.5], [53, 19], [47, 27], [3, 27], [0, 22], [0, 5]],
  rooms: [
    { id: 'captain', name: 'Captain’s cabin', x: 6, y: 1, w: 9, h: 5, tint: '#4a2f2a' },
    { id: 'bridge', name: 'Bridge', x: 19, y: 1, w: 14, h: 5, tint: '#1f4350' },
    { id: 'radio', name: 'Radio room', x: 37, y: 1, w: 9, h: 5, tint: '#2f3a55' },
    { id: 'engine', name: 'Engine room', x: 1, y: 10, w: 10, h: 7, tint: '#403026' },
    { id: 'ballroom', name: 'Ballroom', x: 17, y: 10, w: 19, h: 7, tint: '#55283a' },
    { id: 'anchor', name: 'Anchor deck', x: 42, y: 10, w: 10, h: 7, tint: '#26443f' },
    { id: 'boilers', name: 'Boilers', x: 6, y: 21, w: 11, h: 5, tint: '#4a2a1e' },
    { id: 'cargo', name: 'Cargo hold', x: 21, y: 21, w: 12, h: 5, tint: '#3d3a26' },
    { id: 'cabins', name: 'Cabins', x: 37, y: 21, w: 9, h: 5, tint: '#33304f' },
  ],
  halls: [
    { x: 5, y: 7, w: 42, h: 2 }, // the upper deck, bow to stern
    { x: 5, y: 18, w: 42, h: 2 }, // the lower deck
    { x: 9, y: 6, w: 2, h: 1 }, // upper deck – captain's cabin
    { x: 21, y: 6, w: 2, h: 1 }, // – bridge
    { x: 29, y: 6, w: 2, h: 1 }, // – bridge
    { x: 41, y: 6, w: 2, h: 1 }, // – radio room
    { x: 5, y: 9, w: 2, h: 1 }, // – engine room
    { x: 19, y: 9, w: 2, h: 1 }, // – ballroom
    { x: 32, y: 9, w: 2, h: 1 }, // – ballroom
    { x: 45, y: 9, w: 2, h: 1 }, // – anchor deck
    { x: 5, y: 17, w: 2, h: 1 }, // lower deck – engine room
    { x: 25, y: 17, w: 3, h: 1 }, // – ballroom
    { x: 45, y: 17, w: 2, h: 1 }, // – anchor deck
    { x: 10, y: 20, w: 2, h: 1 }, // – boilers
    { x: 25, y: 20, w: 2, h: 1 }, // – cargo hold
    { x: 41, y: 20, w: 2, h: 1 }, // – cabins
  ],
  furniture: [
    { kind: 'chandelier', x: 24, y: 12, w: 5, h: 3, tall: false },
    { kind: 'bell', x: 30, y: 11, w: 1, h: 1, tall: false },
    { kind: 'piano', x: 18, y: 12, w: 3, h: 2, tall: false },
    { kind: 'table', x: 32, y: 14, w: 3, h: 1, tall: false },
    { kind: 'bed', x: 11, y: 2, w: 3, h: 1, tall: false },
    { kind: 'wheel', x: 25, y: 2, w: 2, h: 2, tall: false },
    { kind: 'bench', x: 38, y: 3, w: 4, h: 1, tall: false },
    { kind: 'boiler', x: 4, y: 12, w: 3, h: 3, tall: true },
    { kind: 'crate', x: 45, y: 12, w: 2, h: 2, tall: true },
    { kind: 'crate', x: 48, y: 13, w: 1, h: 1, tall: false },
    { kind: 'boiler', x: 8, y: 22, w: 2, h: 2, tall: true },
    { kind: 'boiler', x: 12, y: 22, w: 2, h: 2, tall: true },
    { kind: 'crate', x: 23, y: 22, w: 2, h: 2, tall: true },
    { kind: 'crate', x: 28, y: 23, w: 2, h: 2, tall: true },
    { kind: 'bed', x: 38, y: 23, w: 3, h: 1, tall: false },
    { kind: 'bed', x: 42, y: 23, w: 3, h: 1, tall: false },
  ],
  stations: [
    { id: 'portholes', x: 7.5, y: 1.5, room: 'captain', name: 'Scrape the portholes', game: 'barnacles' },
    { id: 'safe', x: 13.5, y: 4.5, room: 'captain', name: 'Open the captain’s safe', game: 'keypad' },
    { id: 'course', x: 22.5, y: 1.5, room: 'bridge', name: 'Sound the sea floor', game: 'sonar' },
    { id: 'helm', x: 31.5, y: 1.5, room: 'bridge', name: 'Rewire the helm', game: 'cables' },
    { id: 'distress', x: 44.5, y: 1.5, room: 'radio', name: 'Send a distress call', game: 'keypad' },
    { id: 'antenna', x: 37.5, y: 5.5, room: 'radio', name: 'Rewire the antenna', game: 'cables' },
    { id: 'shaft', x: 1.5, y: 11.5, room: 'engine', name: 'Clear the propeller shaft', game: 'barnacles' },
    { id: 'oil', x: 9.5, y: 15.5, room: 'engine', name: 'Check the oil pressure', game: 'pressure' },
    { id: 'lamps', x: 18.5, y: 15.5, room: 'ballroom', name: 'Fix the ballroom lamps', game: 'breakers' },
    { id: 'chain', x: 50.5, y: 11.5, room: 'anchor', name: 'Scrape the anchor chain', game: 'barnacles' },
    { id: 'steam', x: 6.5, y: 24.5, room: 'boilers', name: 'Let off the steam', game: 'pressure' },
    { id: 'manifest', x: 21.5, y: 24.5, room: 'cargo', name: 'Check the cargo list', game: 'keypad' },
    { id: 'heater', x: 44.5, y: 25.5, room: 'cabins', name: 'Reset the cabin heater', game: 'breakers' },
  ],
  fixes: [
    { id: 'fuse', x: 31.5, y: 22.5, room: 'cargo', name: 'Reset the fuse box', game: 'breakers' },
    { id: 'valve-west', x: 1.5, y: 15.5, room: 'engine', name: 'Close the west valve', game: 'valve' },
    { id: 'valve-east', x: 50.5, y: 15.5, room: 'anchor', name: 'Close the east valve', game: 'valve' },
  ],
  pipes: [
    { id: 'p-captain', x: 6.5, y: 4.5, room: 'captain', links: ['p-engine', 'p-boilers'] },
    { id: 'p-engine', x: 9.5, y: 10.5, room: 'engine', links: ['p-captain', 'p-boilers'] },
    { id: 'p-boilers', x: 15.5, y: 24.5, room: 'boilers', links: ['p-captain', 'p-engine'] },
    { id: 'p-bridge', x: 19.5, y: 4.5, room: 'bridge', links: ['p-ballroom', 'p-cargo'] },
    { id: 'p-ballroom', x: 35.5, y: 11.5, room: 'ballroom', links: ['p-bridge', 'p-cargo'] },
    { id: 'p-cargo', x: 27.5, y: 21.5, room: 'cargo', links: ['p-bridge', 'p-ballroom'] },
    { id: 'p-radio', x: 45.5, y: 4.5, room: 'radio', links: ['p-anchor', 'p-cabins'] },
    { id: 'p-anchor', x: 42.5, y: 15.5, room: 'anchor', links: ['p-radio', 'p-cabins'] },
    { id: 'p-cabins', x: 37.5, y: 21.5, room: 'cabins', links: ['p-radio', 'p-anchor'] },
  ],
  bell: { x: 30.5, y: 11.5 },
  gather: { x: 26.5, y: 13.5, rx: 4.1, ry: 2.6 },
};

const VENTS: MapDef<'vents'> = {
  id: 'vents',
  name: 'The Vents',
  about: 'A mine around hot vents: one ring corridor, with a sub bay in the middle.',
  w: 48,
  h: 30,
  look: { sea: ['#24101a', '#0c0409'], specks: '255, 150, 90', wall: ['#574a56', '#3a3039'], face: ['#7d6a74', '#4b3f49'], hall: '#2d2429' },
  rooms: [
    { id: 'lookout', name: 'Lookout', x: 2, y: 1, w: 12, h: 5, tint: '#2b3558' },
    { id: 'worms', name: 'Worm garden', x: 18, y: 1, w: 12, h: 5, tint: '#4b2440' },
    { id: 'drill', name: 'Drill room', x: 34, y: 1, w: 12, h: 5, tint: '#4a3a1c' },
    { id: 'heat', name: 'Heat plant', x: 1, y: 10, w: 8, h: 9, tint: '#55271c' },
    { id: 'bay', name: 'Sub bay', x: 17, y: 11, w: 14, h: 8, tint: '#1c4450' },
    { id: 'sick', name: 'Sick bay', x: 39, y: 10, w: 8, h: 9, tint: '#28504a' },
    { id: 'quarters', name: 'Quarters', x: 2, y: 24, w: 12, h: 5, tint: '#352f52' },
    { id: 'field', name: 'Vent field', x: 18, y: 24, w: 12, h: 5, tint: '#3e1d1a' },
    { id: 'ore', name: 'Ore store', x: 34, y: 24, w: 12, h: 5, tint: '#333a33' },
  ],
  halls: [
    { x: 12, y: 7, w: 24, h: 2 }, // the ring, north
    { x: 12, y: 21, w: 24, h: 2 }, // south
    { x: 12, y: 7, w: 2, h: 16 }, // west
    { x: 34, y: 7, w: 2, h: 16 }, // east
    { x: 14, y: 14, w: 3, h: 2 }, // ring – sub bay
    { x: 31, y: 14, w: 3, h: 2 }, // ring – sub bay
    { x: 23, y: 9, w: 2, h: 2 }, // ring – sub bay
    { x: 12, y: 6, w: 2, h: 1 }, // ring – lookout
    { x: 19, y: 6, w: 2, h: 1 }, // ring – worm garden
    { x: 34, y: 6, w: 2, h: 1 }, // ring – drill room
    { x: 9, y: 14, w: 3, h: 2 }, // ring – heat plant
    { x: 36, y: 14, w: 3, h: 2 }, // ring – sick bay
    { x: 12, y: 23, w: 2, h: 1 }, // ring – quarters
    { x: 27, y: 23, w: 2, h: 1 }, // ring – vent field
    { x: 34, y: 23, w: 2, h: 1 }, // ring – ore store
    // The back ways, outside the ring.
    { x: 4, y: 6, w: 2, h: 4 }, // lookout – heat plant
    { x: 30, y: 2, w: 4, h: 2 }, // worm garden – drill room
    { x: 42, y: 19, w: 2, h: 5 }, // sick bay – ore store
    { x: 14, y: 26, w: 4, h: 2 }, // quarters – vent field
  ],
  furniture: [
    { kind: 'sub', x: 21, y: 13, w: 6, h: 3, tall: false },
    { kind: 'bell', x: 28, y: 12, w: 1, h: 1, tall: false },
    { kind: 'scope', x: 5, y: 2, w: 3, h: 2, tall: false },
    { kind: 'planter', x: 21, y: 2, w: 2, h: 3, tall: false },
    { kind: 'planter', x: 25, y: 2, w: 2, h: 3, tall: false },
    { kind: 'drill', x: 38, y: 2, w: 3, h: 3, tall: true },
    { kind: 'boiler', x: 3, y: 12, w: 2, h: 2, tall: true },
    { kind: 'boiler', x: 3, y: 16, w: 2, h: 2, tall: true },
    { kind: 'bed', x: 42, y: 12, w: 3, h: 1, tall: false },
    { kind: 'bed', x: 42, y: 14, w: 3, h: 1, tall: false },
    { kind: 'bed', x: 42, y: 16, w: 3, h: 1, tall: false },
    { kind: 'bed', x: 4, y: 25, w: 3, h: 1, tall: false },
    { kind: 'bed', x: 4, y: 27, w: 3, h: 1, tall: false },
    { kind: 'vent', x: 20, y: 25, w: 2, h: 2, tall: true },
    { kind: 'vent', x: 25, y: 26, w: 2, h: 2, tall: true },
    { kind: 'crate', x: 38, y: 25, w: 2, h: 2, tall: true },
    { kind: 'crate', x: 41, y: 26, w: 2, h: 2, tall: true },
  ],
  stations: [
    { id: 'glass', x: 2.5, y: 1.5, room: 'lookout', name: 'Wipe the lookout glass', game: 'barnacles' },
    { id: 'quakes', x: 11.5, y: 1.5, room: 'lookout', name: 'Listen for quakes', game: 'sonar' },
    { id: 'worms', x: 23.5, y: 1.5, room: 'worms', name: 'Count the tube worms', game: 'keypad' },
    { id: 'motor', x: 44.5, y: 1.5, room: 'drill', name: 'Rewire the drill', game: 'cables' },
    { id: 'coolant', x: 36.5, y: 4.5, room: 'drill', name: 'Cool the drill bit', game: 'pressure' },
    { id: 'heat', x: 1.5, y: 10.5, room: 'heat', name: 'Balance the heat', game: 'pressure' },
    { id: 'turbine', x: 7.5, y: 17.5, room: 'heat', name: 'Restart the turbine', game: 'breakers' },
    { id: 'sub', x: 17.5, y: 17.5, room: 'bay', name: 'Rewire the sub', game: 'cables' },
    { id: 'oxygen', x: 45.5, y: 10.5, room: 'sick', name: 'Log the oxygen', game: 'keypad' },
    { id: 'scan', x: 39.5, y: 17.5, room: 'sick', name: 'Run a body scan', game: 'sonar' },
    { id: 'showers', x: 2.5, y: 27.5, room: 'quarters', name: 'Fix the hot showers', game: 'breakers' },
    { id: 'crust', x: 18.5, y: 24.5, room: 'field', name: 'Chip the vent crust', game: 'barnacles' },
    { id: 'ore', x: 44.5, y: 27.5, room: 'ore', name: 'Weigh the ore', game: 'keypad' },
  ],
  fixes: [
    { id: 'fuse', x: 28.5, y: 4.5, room: 'worms', name: 'Reset the fuse box', game: 'breakers' },
    { id: 'valve-west', x: 9.5, y: 27.5, room: 'quarters', name: 'Close the west valve', game: 'valve' },
    { id: 'valve-east', x: 44.5, y: 4.5, room: 'drill', name: 'Close the east valve', game: 'valve' },
  ],
  pipes: [
    { id: 'p-lookout', x: 9.5, y: 4.5, room: 'lookout', links: ['p-heat', 'p-quarters'] },
    { id: 'p-heat', x: 7.5, y: 11.5, room: 'heat', links: ['p-lookout', 'p-quarters'] },
    { id: 'p-quarters', x: 9.5, y: 24.5, room: 'quarters', links: ['p-lookout', 'p-heat'] },
    { id: 'p-worms', x: 18.5, y: 1.5, room: 'worms', links: ['p-bay', 'p-field'] },
    { id: 'p-bay', x: 29.5, y: 17.5, room: 'bay', links: ['p-worms', 'p-field'] },
    { id: 'p-field', x: 23.5, y: 27.5, room: 'field', links: ['p-worms', 'p-bay'] },
    { id: 'p-drill', x: 41.5, y: 1.5, room: 'drill', links: ['p-sick', 'p-ore'] },
    { id: 'p-sick', x: 40.5, y: 11.5, room: 'sick', links: ['p-drill', 'p-ore'] },
    { id: 'p-ore', x: 35.5, y: 27.5, room: 'ore', links: ['p-drill', 'p-sick'] },
  ],
  bell: { x: 28.5, y: 12.5 },
  gather: { x: 24, y: 14.5, rx: 4.6, ry: 2.8 },
};

export const MAPS: Record<MapId, GameMap<MapId>> = {
  station: new GameMap<MapId>(STATION),
  wreck: new GameMap<MapId>(WRECK),
  vents: new GameMap<MapId>(VENTS),
};
export const MAP_IDS = Object.keys(MAPS) as MapId[];

/** A map by its id. A dive that began before there was a choice has none: it's on the Station. */
export const mapOf = (id: MapId | undefined): GameMap<MapId> => MAPS[id ?? 'station'] ?? MAPS.station;
