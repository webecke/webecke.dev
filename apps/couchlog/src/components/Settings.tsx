/** Settings: for now, the app's theme. The choice stays on this device. */
import { Dialog } from '@webecke/ui';
import { Check } from 'lucide-react';
import { DEFAULT_THEME, THEMES, type ThemeId } from '../lib/theme';

export function SettingsDialog({ open, onClose, theme, onTheme }: { open: boolean; onClose: () => void; theme: ThemeId; onTheme: (id: ThemeId) => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Settings" description="These apply on this device only.">
      <fieldset className="flex flex-col gap-2">
        <legend className="font-heading mb-2 text-lg font-bold">Theme</legend>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {THEMES.map((t) => {
            const [bg, card, lead, hi] = t.swatch;
            const on = theme === t.id;
            return (
              <label
                key={t.id}
                className="has-[:focus-visible]:ring-ring/60 has-[:checked]:border-foreground has-[:checked]:bg-accent relative flex min-h-11 cursor-pointer flex-col gap-2.5 rounded-lg border-2 p-2.5 has-[:focus-visible]:ring-[3px]"
              >
                <input type="radio" name="theme" value={t.id} checked={on} onChange={() => onTheme(t.id)} className="sr-only" />
                {/* A tiny picture of the theme: its page, a card with the lead color, and the highlight. */}
                <span aria-hidden className="grid h-16 grid-rows-[14px_1fr] overflow-hidden rounded-md border" style={{ background: bg }}>
                  <span style={{ background: lead }} />
                  <span className="flex items-center gap-1.5 p-2">
                    <span
                      className="h-full flex-1 rounded-sm"
                      style={{
                        background: card,
                        boxShadow: `inset 0 0 0 1px ${lead}22`,
                      }}
                    />
                    <span className="size-5 rounded-full" style={{ background: hi }} />
                    <span className="size-5 rounded-full" style={{ background: lead }} />
                  </span>
                </span>
                <span className="flex items-start gap-2">
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">
                      {t.name}
                      {t.id === DEFAULT_THEME && <span className="text-muted-foreground font-normal"> (default)</span>}
                    </span>
                    <span className="text-muted-foreground block text-sm">{t.blurb}</span>
                  </span>
                  {on && <Check className="size-5 shrink-0" strokeWidth={3} aria-hidden />}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
    </Dialog>
  );
}
