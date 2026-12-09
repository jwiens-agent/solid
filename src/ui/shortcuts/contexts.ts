// How a keyboard context is shown in the shortcut manager (PLAN T16, R3.6, D35).

const LABELS: Readonly<Record<string, string>> = {
  global: 'Global',
  pastePreview: 'Paste preview',
};

const NOTES: Readonly<Record<string, string>> = {
  pastePreview: 'Active only during a paste preview',
};

/** The tag for a context id: a known context has a label, any other id is shown as it is. */
export function contextLabel(id: string): string {
  return Object.prototype.hasOwnProperty.call(LABELS, id) ? LABELS[id]! : id;
}

/** A sentence for commands outside `global`, or null for `global`. */
export function contextNote(id: string): string | null {
  if (id === 'global') return null;
  return Object.prototype.hasOwnProperty.call(NOTES, id)
    ? NOTES[id]!
    : `Active only in the "${id}" context`;
}
