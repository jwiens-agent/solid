// Key capture for the manager. The dispatcher is paused while a dialog is open (D16), so the
// manager listens itself. While capturing, every key is swallowed (also Esc, so the dialog does
// not close) and handed over as a chord; bare modifier presses are ignored.
import { chordFromEvent, type Chord } from '@solid/keymap';
import { useEffect, useRef } from 'react';

export function useKeyCapture(active: boolean, onChord: (chord: Chord) => void) {
  const handler = useRef(onChord);
  useEffect(() => {
    handler.current = onChord;
  });
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      const chord = chordFromEvent(e);
      if (chord !== null) handler.current(chord);
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [active]);
}
