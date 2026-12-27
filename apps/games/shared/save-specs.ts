/**
 * Every save's rules (shared/saves.ts), by id: the Worker checks and merges saves with
 * these, and the phone uses them to claim a guest's progress for whoever signs in. A
 * game's page imports only its own (from its folder), to keep its download small.
 */
import { ARCADE_BEST } from './arcade-best';
import { BIRDLE_SAVE } from './birdle-save';
import { CHALICE_RECORD } from './chalice/save';
import { EMBER_RECORD } from './ember/save';
import { GATECRASH_SAVE } from './gatecrash/progress';
import { BEACON_SAVE } from './beacon/save';
import { LOWSTAR_SAVE } from './lowstar/account-save';
import { MAKI_SAVE } from './maki-save';
import { PULSE_BESTS } from './pulse/save';
import { ROUNDS_CUSTOM, ROUNDS_PROGRESS } from './rounds/save';
import { WADDLE_SAVE } from './waddle-save';
import { WEAVE_SAVE } from './weave-save';
import { GEMNOOK_SAVE } from './gemnook-save';
import { WORDWOOD_SAVE } from './wordwood-save';
import { NINEFOLD_SAVE } from './ninefold-save';
import { NIGHTSHIFT_SAVE } from './nightshift/save';
import { BANNERFALL_SAVE } from './bannerfall/save';
import { GAMBIT_SAVE } from './gambit/save';
import { FAVORITES_SAVE } from './favorites';
import { TUTORIALS_SEEN } from './tutorials-seen';
import type { SaveId, SaveSpec } from './saves';

export const SAVE_SPECS: Record<SaveId, SaveSpec<unknown>> = {
  gatecrash: GATECRASH_SAVE as SaveSpec<unknown>,
  'chalice-record': CHALICE_RECORD as SaveSpec<unknown>,
  'ember-record': EMBER_RECORD as SaveSpec<unknown>,
  beacon: BEACON_SAVE as SaveSpec<unknown>,
  'pulse-bests': PULSE_BESTS as SaveSpec<unknown>,
  weave: WEAVE_SAVE as SaveSpec<unknown>,
  lowstar: LOWSTAR_SAVE as SaveSpec<unknown>,
  'rounds-progress': ROUNDS_PROGRESS as SaveSpec<unknown>,
  'rounds-custom': ROUNDS_CUSTOM as SaveSpec<unknown>,
  maki: MAKI_SAVE as SaveSpec<unknown>,
  'dash-best': ARCADE_BEST as SaveSpec<unknown>,
  'parry-best': ARCADE_BEST as SaveSpec<unknown>,
  'slinger-best': ARCADE_BEST as SaveSpec<unknown>,
  'tiles-best': ARCADE_BEST as SaveSpec<unknown>,
  'buzzybee-best': ARCADE_BEST as SaveSpec<unknown>,
  'puppatch-best': ARCADE_BEST as SaveSpec<unknown>,
  'turkeytrot-best': ARCADE_BEST as SaveSpec<unknown>,
  'conductor-meadow-best': ARCADE_BEST as SaveSpec<unknown>,
  'conductor-mesa-best': ARCADE_BEST as SaveSpec<unknown>,
  'conductor-harbor-best': ARCADE_BEST as SaveSpec<unknown>,
  'conductor-spiral-best': ARCADE_BEST as SaveSpec<unknown>,
  'conductor-central-best': ARCADE_BEST as SaveSpec<unknown>,
  'waddle-progress': WADDLE_SAVE as SaveSpec<unknown>,
  'birdle-days': BIRDLE_SAVE as SaveSpec<unknown>,
  gemnook: GEMNOOK_SAVE as SaveSpec<unknown>,
  wordwood: WORDWOOD_SAVE as SaveSpec<unknown>,
  ninefold: NINEFOLD_SAVE as SaveSpec<unknown>,
  nightshift: NIGHTSHIFT_SAVE as SaveSpec<unknown>,
  bannerfall: BANNERFALL_SAVE as SaveSpec<unknown>,
  gambit: GAMBIT_SAVE as SaveSpec<unknown>,
  favorites: FAVORITES_SAVE as SaveSpec<unknown>,
  'tutorials-seen': TUTORIALS_SEEN as SaveSpec<unknown>,
};
