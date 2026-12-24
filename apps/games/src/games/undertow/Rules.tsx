/** The host's rules for a dive, in a Webecke Party room's settings (Party.tsx). */
import { Button } from '@webecke/ui';
import type { ReactNode } from 'react';
import { MapPicker } from './MapView';
import { SETTING_CHOICES, maxMimics, type Settings } from '../../../shared/undertow/online';

export function Rules({ settings, players, disabled, onChange }: { settings: Settings; players: number; disabled: boolean; onChange: (s: Settings) => void }) {
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...settings, [k]: v });
  const seg = <K extends 'mimics' | 'cooldown' | 'talk' | 'vote' | 'tasks' | 'bells'>(k: K, label: string, fmt: (v: number) => string) => (
    <Row label={label}>
      <div className="bg-muted flex gap-1 rounded-lg p-1" role="group" aria-label={label}>
        {(SETTING_CHOICES[k] as readonly number[]).map((v) => (
          <Button
            key={v}
            className="min-w-0 flex-1 px-2"
            disabled={disabled || (k === 'mimics' && v > maxMimics(Math.max(players, 4)) && v !== settings.mimics)}
            variant={settings[k] === v ? 'default' : 'ghost'}
            aria-pressed={settings[k] === v}
            onClick={() => set(k, v as Settings[K])}
          >
            {fmt(v)}
          </Button>
        ))}
      </div>
    </Row>
  );
  return (
    <div className="flex flex-col gap-3">
      <MapPicker value={settings.map} disabled={disabled} onChange={(m) => set('map', m)} />
      {seg('mimics', 'Mimics', String)}
      {seg('tasks', 'Jobs each', String)}
      {seg('cooldown', 'Between ambushes', (v) => `${v}s`)}
      {seg('talk', 'Talk before voting', (v) => (v ? `${v}s` : 'None'))}
      {seg('vote', 'Time to vote', (v) => `${v}s`)}
      {seg('bells', 'Bells each', String)}
      <Row label="Say who was a Mimic">
        <div className="bg-muted flex gap-1 rounded-lg p-1" role="group" aria-label="Say who was a Mimic">
          {[true, false].map((v) => (
            <Button
              key={String(v)}
              className="flex-1"
              disabled={disabled}
              variant={settings.reveal === v ? 'default' : 'ghost'}
              aria-pressed={settings.reveal === v}
              onClick={() => set('reveal', v)}
            >
              {v ? 'Yes' : 'No'}
            </Button>
          ))}
        </div>
      </Row>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[10rem_1fr] sm:items-center">
      <span className="text-sm font-semibold">{label}</span>
      {children}
    </div>
  );
}
