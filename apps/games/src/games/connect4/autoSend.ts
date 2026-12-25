/** Whether a tap on a column sends the move at once (Auto-send), kept on this phone. Off until they turn it on. */
import { useState } from 'react';

const KEY = 'games:connect4:v1:auto-send';

function load(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function useAutoSend(): [boolean, (on: boolean) => void] {
  const [auto, setAuto] = useState(load);
  return [
    auto,
    (on) => {
      setAuto(on);
      try {
        localStorage.setItem(KEY, on ? '1' : '0');
      } catch {
        // No storage (a private window): it lasts until they leave the page.
      }
    },
  ];
}
