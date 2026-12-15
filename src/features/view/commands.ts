import {
  VIEW_ANIMATION_MS,
  cameraController,
  orbitPivot,
  prefersReducedMotion,
  selectionOrModelBounds,
} from '../../canvas/camera';
import { viewportAspect } from '../../canvas/renderer';
import { registry } from '../../core/registry';
import type { Projection } from '../../core/state';
import { modelBounds } from '../../model/room';

// View commands stay available during a paste preview, so the user can turn the view (D23).
registry.register({
  id: 'view.home',
  name: 'Home view',
  description: 'Return the camera to the default view of the origin.',
  category: 'View',
  modes: ['idle', 'pastePreview'],
  defaultKeys: ['v h'],
  isEnabled: () => true,
  run: () => {
    cameraController.home();
  },
});

registry.register({
  id: 'view.zoomExtents',
  name: 'Zoom to extents',
  description: 'Frame the whole model. With an empty model, return to the home view.',
  category: 'View',
  modes: ['idle', 'pastePreview'],
  isEnabled: () => true,
  run: (ctx) => {
    const box = modelBounds(ctx.state.project.model.rooms);
    if (box) cameraController.frameBounds(box, viewportAspect());
    else cameraController.home();
  },
});

// --- T10: named views, the orbit cube's command and frame-the-selection ---

/** Animated for 200 ms, or at once when the user prefers reduced motion (§3.6). */
function viewDuration(): number {
  return prefersReducedMotion() ? 0 : VIEW_ANIMATION_MS;
}

interface Direction {
  x: number;
  y: number;
  z: number;
}

/** View directions, from the camera toward the target. Front looks from -y toward +y. */
export const VIEW_DIRECTIONS = {
  top: { x: 0, y: 0, z: -1 },
  bottom: { x: 0, y: 0, z: 1 },
  front: { x: 0, y: 1, z: 0 },
  back: { x: 0, y: -1, z: 0 },
  left: { x: 1, y: 0, z: 0 },
  right: { x: -1, y: 0, z: 0 },
} as const satisfies Record<string, Direction>;

function parseDirection(raw: unknown): { direction: Direction } {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error('view.setOrientation needs { direction: { x, y, z } }');
  }
  const d = Object.prototype.hasOwnProperty.call(raw, 'direction')
    ? (raw as { direction: unknown }).direction
    : undefined;
  if (typeof d !== 'object' || d === null || Array.isArray(d)) {
    throw new Error('view.setOrientation needs { direction: { x, y, z } }');
  }
  const { x, y, z } = d as Record<string, unknown>;
  if (![x, y, z].every((v) => typeof v === 'number' && Number.isFinite(v))) {
    throw new Error('direction must have finite numbers x, y and z');
  }
  const v = { x: x as number, y: y as number, z: z as number };
  if (!(Math.hypot(v.x, v.y, v.z) > 0)) throw new Error('direction must not be the zero vector');
  return { direction: v };
}

registry.register<{ direction: Direction }>({
  id: 'view.setOrientation',
  name: 'Set view direction',
  description:
    'Look along a direction (from the camera toward the target), turning about the orbit pivot.',
  category: 'View',
  modes: ['idle', 'pastePreview'],
  parseArgs: parseDirection,
  isEnabled: () => true,
  run: (ctx, args) => {
    if (!args) {
      ctx.ui.notify('view.setOrientation needs a direction');
      return;
    }
    cameraController.setView(args.direction, orbitPivot(ctx.state), { duration: viewDuration() });
  },
});

const NAMED_VIEWS: { face: keyof typeof VIEW_DIRECTIONS; name: string; key: string }[] = [
  { face: 'top', name: 'Top view', key: 'v t' },
  { face: 'bottom', name: 'Bottom view', key: 'v u' },
  { face: 'front', name: 'Front view', key: 'v f' },
  { face: 'back', name: 'Back view', key: 'v k' },
  { face: 'left', name: 'Left view', key: 'v l' },
  { face: 'right', name: 'Right view', key: 'v r' },
];

for (const { face, name, key } of NAMED_VIEWS) {
  registry.register({
    id: `view.${face}`,
    name,
    description:
      face === 'top' || face === 'bottom'
        ? `Look straight ${face === 'top' ? 'down' : 'up'}, with +y up on the screen.`
        : `Look at the ${face} of the model.`,
    category: 'View',
    modes: ['idle', 'pastePreview'],
    defaultKeys: [key],
    isEnabled: () => true,
    run: (ctx) => {
      cameraController.setView(VIEW_DIRECTIONS[face], orbitPivot(ctx.state), {
        duration: viewDuration(),
      });
    },
  });
}

registry.register({
  id: 'view.orbitToSelection',
  name: 'Frame selection',
  description:
    'Frame the selection, or the whole model if nothing is selected, keeping the view direction. With an empty model, frames the origin.',
  category: 'View',
  modes: ['idle', 'pastePreview'],
  defaultKeys: ['f'],
  isEnabled: () => true,
  run: (ctx) => {
    const box = selectionOrModelBounds(ctx.state) ?? {
      min: { x: 0, y: 0, z: 0 },
      max: { x: 0, y: 0, z: 0 },
    };
    cameraController.animateFrame(box, viewportAspect(), viewDuration());
  },
});

// --- T33: orthographic projection (D61, D62, D63, D67) ---

const PROJECTION_LABEL: Record<Projection, string> = {
  perspective: 'Perspective',
  orthographic: 'Orthographic',
};

// A preference, not a model change: no undo step. The switch is instant (Q27), and the view
// keeps its target, direction and distance, so the scale at the target does not change.
registry.register({
  id: 'view.toggleProjection',
  name: 'Toggle perspective / orthographic',
  description: 'Switch the 3D view between perspective and orthographic projection.',
  category: 'View',
  modes: ['idle', 'pastePreview'],
  defaultKeys: ['Ctrl+Shift+O'],
  isEnabled: () => true,
  run: (ctx) => {
    ctx.setPrefs({
      projection: ctx.state.prefs.projection === 'orthographic' ? 'perspective' : 'orthographic',
    });
  },
  toolbar: {
    group: 'view',
    order: 10,
    label: (s) => PROJECTION_LABEL[s.prefs.projection],
    pressed: (s) => s.prefs.projection === 'orthographic',
  },
});
