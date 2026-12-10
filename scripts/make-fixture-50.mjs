// Generates e2e/fixtures/rooms-50.solid.json (PLAN T18): 25 rooms in a 5x5 grid, on 2 storeys,
// every room touching its neighbours. Run `node scripts/make-fixture-50.mjs` after changing the
// numbers here, and commit the result. `--check` fails if the committed file is out of date.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const COLS = 5;
export const ROWS = 5;
export const STOREYS = 2;
export const WIDTH = 4; // metres, along x
export const DEPTH = 3; // metres, along y
export const HEIGHT = 3; // metres, floor to ceiling

/** The partner pairs the grid has: shared walls on each storey, and floor/ceiling pairs. */
export const PAIRS = {
  walls: STOREYS * (ROWS * (COLS - 1) + COLS * (ROWS - 1)),
  floors: (STOREYS - 1) * COLS * ROWS,
};

export function makeProject() {
  const rooms = [];
  for (let s = 0; s < STOREYS; s++) {
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        rooms.push({
          id: `r${s}-${i}-${j}`,
          name: `Room ${s}-${i}-${j}`,
          x: i * WIDTH,
          y: j * DEPTH,
          width: WIDTH,
          depth: DEPTH,
          base: s * HEIGHT,
          height: HEIGHT,
          typeOverrides: {},
        });
      }
    }
  }
  return {
    format: 'solid-project',
    schemaVersion: 1,
    units: 'IP',
    gridSize: 0.3048,
    snap: true,
    northAngle: 0,
    site: { name: null, latitude: null, longitude: null, timeZone: null, elevation: null },
    rooms,
  };
}

const target = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'e2e',
  'fixtures',
  'rooms-50.solid.json',
);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const text = JSON.stringify(makeProject(), null, 2) + '\n';
  if (process.argv.includes('--check')) {
    if (readFileSync(target, 'utf8') !== text) {
      console.error(
        'e2e/fixtures/rooms-50.solid.json is out of date: run scripts/make-fixture-50.mjs',
      );
      process.exit(1);
    }
  } else {
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
    console.log(`wrote ${target}`);
  }
}
