// Paste in place: exactly on the originals (offset 0, 0, 0). No preview.
import type { PlacementStrategy } from '../pipeline';

export const inPlace: PlacementStrategy<never, never> = {
  id: 'inPlace',
  start: () => ({ placement: { offset: { x: 0, y: 0, z: 0 } } }),
  place: () => ({ offset: { x: 0, y: 0, z: 0 } }),
  confirmOnClick: false,
};
