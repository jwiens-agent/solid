import { cameraController } from '../../canvas/camera';
import { viewportAspect } from '../../canvas/renderer';
import { registry } from '../../core/registry';
import { modelBounds } from '../../model/room';

// View commands stay available during a paste preview, so the user can turn the view (D23).
registry.register({
  id: 'view.home',
  name: 'Home view',
  description: 'Return the camera to the default view of the origin.',
  category: 'View',
  modes: ['idle', 'pastePreview'],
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
