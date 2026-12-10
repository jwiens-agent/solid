import { useEffect, useRef, useSyncExternalStore } from 'react';
import {
  cancelDraw,
  confirmHeight,
  getDrawState,
  setHeightText,
  subscribeDraw,
} from '../canvas/tools/drawBox';

/**
 * The height field of the draw box tool, near the cursor once both corners are set. Enter
 * confirms and Esc cancels. It is a text field, so typed digits never reach the shortcuts.
 */
export function HeightPrompt() {
  const draw = useSyncExternalStore(subscribeDraw, getDrawState);
  const input = useRef<HTMLInputElement>(null);
  const active = draw.phase === 'height';
  useEffect(() => {
    if (active) {
      input.current?.focus();
      input.current?.select();
    }
  }, [active]);
  if (!active) return null;
  const left = Math.max(0, (draw.at?.x ?? 0) + 12);
  const top = Math.max(0, (draw.at?.y ?? 0) + 12);
  return (
    <div
      data-testid="height-prompt"
      style={{
        position: 'absolute',
        left,
        top,
        padding: '6px 8px',
        background: 'rgba(37, 42, 51, 0.95)',
        border: '1px solid #3b4252',
        borderRadius: 4,
      }}
    >
      <label>
        Height{' '}
        <input
          ref={input}
          type="text"
          data-testid="height-input"
          data-field="drawHeight"
          aria-label="Room height"
          value={draw.heightText}
          size={10}
          onChange={(e) => setHeightText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              confirmHeight();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              cancelDraw();
            }
          }}
        />
      </label>
      {draw.error !== null && (
        <div role="alert" data-testid="height-error" style={{ color: '#ff8c8c' }}>
          {draw.error}
        </div>
      )}
    </div>
  );
}
