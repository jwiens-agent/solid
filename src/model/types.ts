// Model types (PLAN §3.5, rev 2). Types only; logic comes in T6 and T7.

export type FaceKey = 'bottom' | 'top' | 'north' | 'south' | 'east' | 'west';
export type SurfaceType = 'floor' | 'externalWall' | 'internalWall' | 'ceiling' | 'roof';

export interface Room {
  id: string;
  name: string;
  /** South-west corner of the footprint, metres. */
  x: number;
  y: number;
  /** Along +x (east), metres. */
  width: number;
  /** Along +y (north), metres. */
  depth: number;
  /** Base elevation (floor), metres. */
  base: number;
  /** Floor to ceiling, metres. */
  height: number;
  typeOverrides: Partial<Record<FaceKey, SurfaceType>>;
}

/** Metres (also used by the clipboard, §3.10). */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Optional placeholders in Phase 1; null = not set (§3.14). */
export interface Site {
  name: string | null;
  /** Degrees, north positive, -90..90. */
  latitude: number | null;
  /** Degrees, east positive, -180..180. */
  longitude: number | null;
  /** Hours from GMT, west negative, -12..14. */
  timeZone: number | null;
  /** Metres above sea level, -300..<8900. */
  elevation: number | null;
}

export interface Model {
  rooms: readonly Room[];
  /** Degrees in [0, 360): EnergyPlus Building North Axis (D31). */
  northAngle: number;
  site: Site;
}
