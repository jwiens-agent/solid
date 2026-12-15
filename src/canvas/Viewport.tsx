import { gestureChordFromEvent } from '@solid/keymap';
import { useEffect, useRef } from 'react';
import { registry } from '../core/registry';
import { getState, subscribe } from '../core/store';
import { HeightPrompt } from '../ui/HeightPrompt';
import { PastePreviewPanel } from '../ui/PastePreviewPanel';
import { getStrategy } from '../clipboard/pipeline';
import { GhostLayer, pointerMoved } from './ghost';
import { cameraGestureFor } from '../prefs/gestures';
import { cameraController, orbitPivot } from './camera';
import { directionForRegion } from './orbitCube';
import { bindPickHost, createPickHost } from './picking';
import {
  PointerRouter,
  pointerTracker,
  zoomAnchor,
  createGroundResolver,
  viewportNdc,
  type PointerInput,
} from './pointer';
import { BACKGROUND_COLOR, SceneRenderer, setViewportProbe } from './renderer';
import { Legend } from './Legend';
import { SceneSync, projectToRect, setScreenPointProbe } from './sceneSync';
import { attachDrawBoxKeys } from './tools/drawBox';
import './tools/select';
import { getTool } from './tools/types';

export { BACKGROUND_COLOR };

function inputFrom(e: PointerEvent, rect: DOMRect): PointerInput {
  return {
    pointerId: e.pointerId,
    button: e.button,
    x: e.clientX - rect.left,
    y: e.clientY - rect.top,
    ctrlKey: e.ctrlKey,
    altKey: e.altKey,
    shiftKey: e.shiftKey,
    metaKey: e.metaKey,
  };
}

/**
 * Mounts the renderer and routes pointer and wheel events (PLAN §3.6). The gesture table comes
 * from the user's preferences on every press, so a change in Preferences applies at once.
 * Plain left and plain right are never navigation; the table cannot hold them.
 */
export function Viewport() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new SceneRenderer(canvas, cameraController);
    const rect = () => canvas.getBoundingClientRect();
    const settings = () => getState().project.settings;

    const size = () => ({ width: canvas.clientWidth, height: canvas.clientHeight });
    const ndc = (x: number, y: number) => viewportNdc(x, y, size());
    // One snapped projection, shared by tool events and the cursor tracker.
    const groundSource = {
      sync: () => renderer.syncCamera(),
      // The projection can change while mounted, so the camera is read at call time (D61).
      get camera() {
        return renderer.activeCamera;
      },
      size,
      settings,
    };
    const ground = createGroundResolver(groundSource);
    // One host: rays and work-plane projection for picking, the draw box and the surface drag.
    bindPickHost(createPickHost(groundSource));
    const sceneSync = new SceneSync(renderer.scene, () => renderer.invalidate());
    const stopDrawKeys = attachDrawBoxKeys();
    // The one world-point projector behind __solid.screenOf and screenPoint (T29). It projects
    // through the active camera, so it is right in both projections (D61, D66).
    setScreenPointProbe((p) => {
      renderer.syncCamera();
      return projectToRect(p, renderer.activeCamera, rect());
    });
    // The projection preference drives the controller (D62). Loading wrote nothing; this only
    // follows the store.
    const syncProjection = () => cameraController.setProjection(getState().prefs.projection);
    syncProjection();
    const stopProjection = subscribe(syncProjection);
    pointerTracker.bind(ground);

    const router = new PointerRouter({
      controller: cameraController,
      gestureFor: (input) => {
        const chord = gestureChordFromEvent(input);
        return chord ? cameraGestureFor(getState().prefs, chord) : null;
      },
      pivot: () => orbitPivot(getState()),
      zoomAnchor: (x, y) => {
        renderer.syncCamera();
        const p = ndc(x, y);
        return zoomAnchor(renderer.activeCamera, cameraController, p.x, p.y);
      },
      viewportHeight: () => Math.max(1, canvas.clientHeight),
      tool: () => getTool(getState().tool),
      toolsEnabled: () => getState().mode.kind === 'idle',
      ground,
      // A paste preview: pointer moves steer the ghost (never the store) and a plain left click
      // places it when the strategy says so (T15b).
      preview: {
        move: () => pointerMoved(),
        click: () => {
          const mode = getState().mode;
          if (mode.kind !== 'pastePreview') return;
          if (!getStrategy(mode.session.strategy)?.confirmOnClick) return;
          registry.run('paste.confirm', undefined, 'mouse');
        },
      },
    });

    // Tools turn off when a preview starts (mode leaves idle): a tool-owned press is cancelled
    // at once and the active tool drops any half-made gesture (D36 n2, T15b).
    let wasIdle = getState().mode.kind === 'idle';
    const watchMode = () => {
      const idle = getState().mode.kind === 'idle';
      if (wasIdle && !idle) router.toolsTurnedOff();
      wasIdle = idle;
    };
    const stopWatchingMode = subscribe(watchMode);

    const ghostLayer = new GhostLayer(renderer.scene, () => renderer.invalidate());

    const syncSettings = () => renderer.setGridSize(settings().gridSize);
    syncSettings();
    const unsubscribe = subscribe(syncSettings);

    setViewportProbe(() => ({
      frames: renderer.frames(),
      gridSize: renderer.gridSize(),
      toolEvents: router.toolEventCounts(),
      aspect: renderer.aspect(),
      cube: renderer.cube.info(),
      cursor: pointerTracker.current(),
    }));

    // Records the position before routing, so the tracker and the tool's `ground` agree on every
    // event. A captured pointer outside the canvas clears the tracker instead of tracking it.
    const track = (e: PointerEvent, r: DOMRect) => {
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      if (x >= 0 && y >= 0 && x <= r.width && y <= r.height) pointerTracker.move(x, y);
      else pointerTracker.clear();
    };
    const onDown = (e: PointerEvent) => {
      // D47: the press's default action (which would move the focus) is cancelled below, so a
      // focused control outside the viewport (an Inspector field, a list, a toolbar button) would
      // keep the keys. Blur it first. The height prompt is inside the container and keeps focus.
      const active = document.activeElement;
      if (
        active instanceof HTMLElement &&
        active !== document.body &&
        !canvas.parentElement?.contains(active)
      ) {
        active.blur();
      }
      const r = rect();
      track(e, r);
      // The orbit cube sits over the canvas: a press on one of its regions is a view click, never
      // a tool or camera event (R4.2). A press in the widget's box that misses the cube (the
      // empty corners) goes down the normal path, so a Shift+middle drag there still orbits.
      const px = e.clientX - r.left;
      const py = e.clientY - r.top;
      if (renderer.cube.contains(px, py)) {
        renderer.cube.sync(cameraController);
        const region = renderer.cube.pick(px, py);
        if (region) {
          e.preventDefault();
          if (e.button === 0) {
            registry.run('view.setOrientation', { direction: directionForRegion(region) }, 'mouse');
          }
          return;
        }
      }
      const input = inputFrom(e, r);
      if (!router.pointerDown(input)) return;
      e.preventDefault();
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // The pointer is already gone; the up or cancel event ends the press.
      }
    };
    const onMove = (e: PointerEvent) => {
      const r = rect();
      track(e, r);
      router.pointerMove(inputFrom(e, r));
    };
    const onUp = (e: PointerEvent) => {
      const r = rect();
      track(e, r);
      router.pointerUp(inputFrom(e, r));
    };
    const onCancel = () => router.cancel();
    const onLeave = () => pointerTracker.clear();
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = rect();
      router.wheel({
        deltaY: e.deltaY,
        deltaMode: e.deltaMode,
        x: e.clientX - r.left,
        y: e.clientY - r.top,
      });
    };
    // Phase 1 has no context menu, and right-button drags need the default stopped (§2).
    const stop = (e: Event) => e.preventDefault();
    // Firefox on Windows starts autoscroll on a middle-button mousedown.
    const onMouseDown = (e: MouseEvent) => {
      if (e.button === 1) e.preventDefault();
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onCancel);
    canvas.addEventListener('lostpointercapture', onCancel);
    canvas.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('contextmenu', stop);
    canvas.addEventListener('mousedown', onMouseDown);
    window.addEventListener('blur', onCancel);

    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onCancel);
      canvas.removeEventListener('lostpointercapture', onCancel);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('contextmenu', stop);
      canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('blur', onCancel);
      unsubscribe();
      stopWatchingMode();
      stopProjection();
      ghostLayer.dispose();
      stopDrawKeys();
      bindPickHost(null);
      setScreenPointProbe(null);
      sceneSync.dispose();
      setViewportProbe(null);
      pointerTracker.bind(null);
      pointerTracker.clear();
      router.cancel();
      renderer.dispose();
    };
  }, []);

  return (
    <>
      <canvas ref={canvasRef} data-testid="viewport" style={{ touchAction: 'none' }} />
      <Legend />
      <PastePreviewPanel />
      <HeightPrompt />
    </>
  );
}
