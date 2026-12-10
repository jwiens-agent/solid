import { useSyncExternalStore } from 'react';
import { ghostInfo, subscribeGhost } from '../canvas/ghost';
import { getState, subscribe } from '../core/store';
import { registry } from '../core/registry';
import { bindings } from '../keyboard/bindings';
import { formatSequence } from '@solid/keymap';

const TITLES: Record<string, string> = {
  atCursor: 'Paste at cursor',
  adjacent: 'Paste adjacent',
  inPlace: 'Paste',
};

const SIDES: { id: string; label: string }[] = [
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
  { id: 'back', label: 'Back' },
  { id: 'front', label: 'Front' },
  { id: 'above', label: 'Above' },
  { id: 'below', label: 'Below' },
];

function keysFor(command: string): string[] {
  return bindings
    .table()
    .all()
    .filter((b) => b.command === command && b.context === 'pastePreview')
    .map((b) => formatSequence(b.keys));
}

function keysOf(command: string): string {
  const k = keysFor(command);
  return k.length > 0 ? ` (${k.join(' or ')})` : '';
}

/** "ArrowLeft ArrowRight …: side · Tab: next · Enter: place · Esc: cancel", from the live table. */
function hint(adjacent: boolean): string {
  const part = (label: string, ids: string[]): string | null => {
    const keys = ids.flatMap(keysFor);
    return keys.length > 0 ? `${keys.join(' ')}: ${label}` : null;
  };
  const sides = ['left', 'right', 'back', 'front', 'above', 'below'].map((s) => `paste.side.${s}`);
  return [
    adjacent ? part('side', sides) : null,
    adjacent ? part('next', ['paste.side.next']) : null,
    adjacent ? part('previous', ['paste.side.prev']) : null,
    part('place', ['paste.confirm']),
    part('cancel', ['paste.cancel']),
  ]
    .filter((p): p is string => p !== null)
    .join(' · ');
}

/**
 * The panel that shows while a paste preview runs (T15b): what is being placed, the side
 * buttons of paste adjacent, and Place / Cancel. Each button runs the same command as the key
 * (D22), so the panel and the keyboard cannot disagree. Pan, orbit and zoom stay available.
 */
export function PastePreviewPanel() {
  const mode = useSyncExternalStore(subscribe, () => getState().mode);
  useSyncExternalStore(subscribeGhost, () => ghostInfo()?.offset.x ?? 0);
  useSyncExternalStore(bindings.subscribe, () => bindings.table());
  if (mode.kind !== 'pastePreview') return null;
  const strategy = mode.session.strategy;
  const info = ghostInfo();
  const side = (info?.state as { side?: string } | null)?.side;
  const run = (id: string) => () => registry.run(id, undefined, 'toolbar');
  return (
    <div
      data-testid="paste-preview-panel"
      role="group"
      aria-label="Paste preview"
      style={{
        position: 'absolute',
        left: 12,
        top: 12,
        padding: '8px 10px',
        background: 'rgba(37, 42, 51, 0.95)',
        border: '1px solid #3b4252',
        borderRadius: 4,
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
      }}
    >
      <strong data-testid="paste-preview-title">{TITLES[strategy] ?? 'Paste'}</strong>
      <span data-testid="paste-preview-keys">{hint(strategy === 'adjacent')}</span>
      {strategy === 'adjacent' && (
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {SIDES.map((s) => (
            <button
              key={s.id}
              type="button"
              data-testid={`paste-side-${s.id}`}
              aria-pressed={side === s.id}
              onClick={run(`paste.side.${s.id}`)}
            >
              {s.label}
            </button>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', gap: 4 }}>
        <button type="button" data-testid="paste-confirm" onClick={run('paste.confirm')}>
          Place{keysOf('paste.confirm')}
        </button>
        <button type="button" data-testid="paste-cancel" onClick={run('paste.cancel')}>
          Cancel{keysOf('paste.cancel')}
        </button>
      </div>
    </div>
  );
}
