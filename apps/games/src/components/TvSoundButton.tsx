/**
 * A party TV's Sound button: the TV's own mute (src/sound.ts), the same on every game's TV
 * screen and the room's lobby, top right beside full screen. It says which way it is, in
 * words: "Sound on" with a speaker, "Muted", or "Click to turn on sound" while the browser
 * still holds sound back (a click or a key anywhere on the page turns it on, with a chime).
 */
import { Button, cn } from '@webecke/ui';
import { Volume2, VolumeX } from 'lucide-react';
import { useTvSoundButton, type SoundButtonState } from '../sound';

/** What the button says, for each state. */
export function tvSoundWords(sound: Pick<SoundButtonState, 'on' | 'blocked'>): { text: string; label: string } {
  if (sound.blocked) return { text: 'Click to turn on sound', label: 'Click to turn on sound' };
  return sound.on ? { text: 'Sound on', label: 'Sound on. Mute this TV' } : { text: 'Muted', label: 'Muted. Unmute this TV' };
}

export function TvSoundButton({ sound, className }: { sound: SoundButtonState; className?: string }) {
  const { text, label } = tvSoundWords(sound);
  return (
    <Button
      variant="ghost"
      aria-label={label}
      title={label}
      onClick={sound.toggle}
      className={cn('shrink-0', className, sound.blocked ? 'text-(--brand-accent) ring-2 ring-current' : !sound.on && 'opacity-80')}
    >
      {sound.on && !sound.blocked ? <Volume2 /> : <VolumeX />}
      {text}
    </Button>
  );
}

/** The party TV's own Sound button, for a game's TV screen with no sounds of its own to switch. */
export function PartyTvSound({ className }: { className?: string }) {
  return <TvSoundButton sound={useTvSoundButton()} className={className} />;
}
