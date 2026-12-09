// Key capture for the manager. The dispatcher is paused while a dialog is open (D16), so the
// manager listens itself. While capturing, every key is swallowed (also Esc, so the dialog does
// not close) and handed over as a chord; bare modifier presses are ignored.
import { chordFromEvent, type Chord } from '@solid/keymap';
import { useEffect, useRef } from 'react';

export function useKeyCapture(
  active: boolean,
  onChord: (chord: Chord) => void,
  passThrough?: (e: KeyboardEvent) => boolean,
) {
  const handler = useRef(onChord);
  const pass = useRef(passThrough);
  useEffect(() => {
    handler.current = onChord;
    pass.current = passThrough;
  });
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if (pass.current?.(e)) return; // the key keeps its normal behaviour (Tab, a focused button)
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
