/**
 * What the browser says about the page's sound, for a party TV opened with `?sounddebug`
 * (`/party/<CODE>/tv?sounddebug`): so someone whose TV stays silent can read out what
 * Safari reports. It shows the AudioContext's state and its last changes, its clock (it
 * should tick), its sample rate, the audio session's type (iPhones and iPads), the last
 * press and what its resume() did. **Test beep** plays a tone straight to the speakers,
 * past every level and mute.
 */
import { Button } from '@webecke/ui';
import { useEffect, useState } from 'react';
import { audioContextClass, engine } from '../sound';

export const wantsSoundDebug = (): boolean => typeof location !== 'undefined' && new URLSearchParams(location.search).has('sounddebug');

function beep() {
  void engine.unlock('test beep');
  const a = engine.ctx;
  if (!a) return;
  const t = a.currentTime;
  const o = a.createOscillator();
  const g = a.createGain();
  o.frequency.value = 880;
  g.gain.setValueAtTime(0.2, t);
  g.gain.linearRampToValueAtTime(0, t + 0.4);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + 0.45);
}

export function SoundDebug() {
  const [, redraw] = useState(0);
  useEffect(() => {
    const id = setInterval(() => redraw((n) => n + 1), 250);
    const off = engine.subscribe(() => redraw((n) => n + 1));
    return () => {
      clearInterval(id);
      off();
    };
  }, []);
  const d = engine.debug();
  const C = audioContextClass();
  const rows: [string, string][] = [
    ['AudioContext', C ? (C.name === 'webkitAudioContext' ? 'webkitAudioContext' : 'yes') : 'missing'],
    ['state', d.state],
    ['currentTime', d.currentTime === null ? '–' : d.currentTime.toFixed(2)],
    ['sampleRate', d.sampleRate === null ? '–' : String(d.sampleRate)],
    ['audioSession', d.session ?? 'none'],
    ['blocked', String(engine.blocked())],
    ['stalled / failed', `${d.stalled} / ${d.failed}`],
    ['contexts made', String(d.made)],
    ['last press', d.lastPress ?? '–'],
    ['resume', d.lastResume ?? '–'],
    ['history', d.history.map((h) => `${new Date(h.at).toLocaleTimeString()} ${h.state}`).join(', ') || '–'],
  ];
  return (
    <aside aria-label="Sound debug" className="fixed bottom-3 left-3 z-[90] max-w-md rounded-xl bg-black/85 p-3 font-mono text-sm text-white shadow-lg">
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-white/60">{k}</dt>
            <dd className="break-words">{v}</dd>
          </div>
        ))}
      </dl>
      <Button size="sm" className="mt-2" onClick={beep}>
        Test beep
      </Button>
    </aside>
  );
}
