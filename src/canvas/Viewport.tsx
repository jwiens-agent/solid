import { useEffect, useRef } from 'react';
import { WebGLRenderer } from 'three';

/** Background colour of the 3D viewport. The e2e smoke test reads a pixel and compares it. */
export const BACKGROUND_COLOR = 0x2b303b;

/**
 * Stub: creates a WebGLRenderer and clears to the background colour. T9 replaces the body.
 * `preserveDrawingBuffer` lets the smoke test read a pixel back; T9 may drop it.
 */
export function Viewport() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    renderer.setClearColor(BACKGROUND_COLOR, 1);
    const resize = () => {
      const { clientWidth, clientHeight } = canvas;
      renderer.setPixelRatio(1);
      renderer.setSize(clientWidth, clientHeight, false);
      renderer.clear();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      renderer.dispose();
    };
  }, []);

  return <canvas ref={canvasRef} data-testid="viewport" />;
}
