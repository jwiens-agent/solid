// The project file: save and open (PLAN §3.8). Pure functions, no DOM.
// The file holds the rooms, the settings, the north angle and the site. It holds no derived
// surface data (D26): surfaces, boundary conditions, partners and overlaps are recomputed.

import type { ProjectState, ProjectSettings } from '../core/state';
import { createRoom, FACE_ORDER, isSurfaceType } from './room';
import { emptySite, validateNorthAngle, validateSite } from './site';
import type { FaceKey, Model, Room, SurfaceType } from './types';

export const PROJECT_FORMAT = 'solid-project';
export const SCHEMA_VERSION = 1;

export type RoomResult = { ok: true; room: Room } | { ok: false; error: string };
export type ProjectResult = ProjectState | { error: string };

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Validates one room as read from a file or from the clipboard (§3.10). Numbers are rounded to
 * 1e-6 m by `createRoom`. Unknown keys are ignored. The error names the bad field.
 */
export function validateRoom(value: unknown): RoomResult {
  if (!isRecord(value)) return { ok: false, error: 'a room must be an object' };
  if (typeof value.id !== 'string' || value.id === '') {
    return { ok: false, error: 'id must be a non-empty text' };
  }
  if (typeof value.name !== 'string') return { ok: false, error: 'name must be text' };
  const nums: Record<string, number> = {};
  for (const f of ['x', 'y', 'width', 'depth', 'base', 'height'] as const) {
    const v = value[f];
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      return { ok: false, error: `${f} must be a finite number` };
    }
    if ((f === 'width' || f === 'depth' || f === 'height') && v <= 0) {
      return { ok: false, error: `${f} must be greater than zero` };
    }
    nums[f] = v;
  }
  const typeOverrides: Partial<Record<FaceKey, SurfaceType>> = {};
  const raw = value.typeOverrides;
  if (raw !== undefined && raw !== null) {
    if (!isRecord(raw)) return { ok: false, error: 'typeOverrides must be an object' };
    for (const key of Object.keys(raw)) {
      if (!(FACE_ORDER as readonly string[]).includes(key)) {
        return { ok: false, error: `typeOverrides has an unknown face "${key}"` };
      }
      const t = raw[key];
      if (!isSurfaceType(t)) {
        return { ok: false, error: `typeOverrides.${key} is an unknown surface type` };
      }
      typeOverrides[key as FaceKey] = t;
    }
  }
  try {
    const room = createRoom({
      id: value.id,
      name: value.name,
      x: nums.x!,
      y: nums.y!,
      width: nums.width!,
      depth: nums.depth!,
      base: nums.base!,
      height: nums.height!,
      typeOverrides,
    });
    return { ok: true, room };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** The text of a project file (§3.8). Same state in, same text out. */
export function toProjectJson(state: ProjectState): string {
  const { model, settings } = state;
  const file = {
    format: PROJECT_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    units: settings.units,
    gridSize: settings.gridSize,
    snap: settings.snap,
    northAngle: model.northAngle,
    site: {
      name: model.site.name,
      latitude: model.site.latitude,
      longitude: model.site.longitude,
      timeZone: model.site.timeZone,
      elevation: model.site.elevation,
    },
    rooms: model.rooms.map((r) => ({
      id: r.id,
      name: r.name,
      x: r.x,
      y: r.y,
      width: r.width,
      depth: r.depth,
      base: r.base,
      height: r.height,
      typeOverrides: { ...r.typeOverrides },
    })),
  };
  return JSON.stringify(file, null, 2);
}

/** Reads a project file. Never throws: a problem comes back as `{ error }` (§3.8). */
export function fromProjectJson(text: string): ProjectResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { error: 'The file is not valid JSON' };
  }
  if (!isRecord(data) || data.format !== PROJECT_FORMAT) {
    return { error: `This is not a solid project file (format must be "${PROJECT_FORMAT}")` };
  }
  const version = data.schemaVersion;
  if (typeof version === 'number' && version > SCHEMA_VERSION) {
    return { error: 'This file was made by a newer version of solid' };
  }
  if (version !== SCHEMA_VERSION) return { error: `schemaVersion must be ${SCHEMA_VERSION}` };

  if (data.units !== 'IP' && data.units !== 'SI') return { error: 'units must be "IP" or "SI"' };
  const gridSize = data.gridSize;
  if (typeof gridSize !== 'number' || !Number.isFinite(gridSize) || gridSize <= 0) {
    return { error: 'gridSize must be a number greater than zero' };
  }
  if (typeof data.snap !== 'boolean') return { error: 'snap must be true or false' };
  const settings: ProjectSettings = { units: data.units, gridSize, snap: data.snap };

  // Rev 2 (R6.4): both are optional in a file; a missing one takes its default.
  let northAngle = 0;
  if (Object.hasOwn(data, 'northAngle')) {
    const n = validateNorthAngle(data.northAngle);
    if (!n.ok) return { error: `northAngle: ${n.error}` };
    northAngle = n.value;
  }
  let site = emptySite();
  if (Object.hasOwn(data, 'site')) {
    const s = validateSite(data.site);
    if (!s.ok) return { error: `site: ${s.errors.join('; ')}` };
    site = s.site;
  }

  if (!Array.isArray(data.rooms)) return { error: 'rooms must be a list' };
  const rooms: Room[] = [];
  const seen = new Set<string>();
  for (const [i, value] of data.rooms.entries()) {
    const r = validateRoom(value);
    if (!r.ok) return { error: `Room ${i + 1}: ${r.error}` };
    if (seen.has(r.room.id)) return { error: `Room ${i + 1}: duplicate id "${r.room.id}"` };
    seen.add(r.room.id);
    rooms.push(r.room);
  }
  const model: Model = { rooms, northAngle, site };
  return { model, settings };
}
