// Clipboard types (PLAN §3.10). Types only; T15a adds the format and the pipeline.
import type { Room, Vec3 } from '../model/types';

export interface ClipboardPayload {
  format: 'solid-clipboard';
  version: 1;
  /** Absolute SI coordinates, as copied. */
  rooms: Room[];
  /** Of the copied group, at copy time. */
  bounds: { min: Vec3; max: Vec3 };
}

/** Phase 1: a translation. Later versions may add rotation, mirroring, arrays. */
export interface Placement {
  offset: Vec3;
}

export interface PasteSession {
  strategy: string;
  payload: ClipboardPayload;
  state: unknown;
}
