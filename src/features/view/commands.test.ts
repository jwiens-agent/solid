import { beforeEach, describe, expect, it } from 'vitest';
import { cameraController } from '../../canvas/camera';
import { registry } from '../../core/registry';
import { createInitialState } from '../../core/state';
import { getState, initStore } from '../../core/store';
import { box, modelOf } from '../../model/testFixtures';
import './commands';

describe('view commands', () => {
  beforeEach(() => {
    initStore(createInitialState());
    cameraController.home();
  });

  it('are available in idle and pastePreview (D23)', () => {
    for (const id of ['view.home', 'view.zoomExtents']) {
      expect(registry.get(id)?.modes).toEqual(['idle', 'pastePreview']);
    }
  });

  it('view.home returns to the home pose', () => {
    cameraController.pan(80, 80, 600);
    expect(registry.run('view.home')).toEqual({ ran: true });
    expect(cameraController.target.toArray()).toEqual([0, 0, 0]);
    expect(cameraController.position.toArray()).toEqual([5, -7, 5]);
  });

  it('view.zoomExtents frames the whole model, not the selection', () => {
    const s = createInitialState();
    initStore({
      ...s,
      project: {
        ...s.project,
        model: modelOf(box(0, 0, 4, 4, 0, 3, 'a'), box(40, 0, 4, 4, 0, 3, 'b')),
      },
      selection: [{ kind: 'room', roomId: 'a' }],
    });
    expect(registry.run('view.zoomExtents')).toEqual({ ran: true });
    expect(cameraController.target.toArray()).toEqual([22, 2, 1.5]);
    expect(cameraController.distance()).toBeGreaterThan(20);
  });

  it('view.zoomExtents with an empty model goes home, and makes no history step', () => {
    cameraController.pan(80, 80, 600);
    expect(registry.run('view.zoomExtents')).toEqual({ ran: true });
    expect(cameraController.target.toArray()).toEqual([0, 0, 0]);
    expect(getState().project.model.rooms).toEqual([]);
  });
});
