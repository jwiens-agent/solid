import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./canvas/Viewport', () => ({
  Viewport: () => <canvas data-testid="viewport" />,
}));

import { App } from './App';

afterEach(cleanup);

describe('App layout', () => {
  it('renders every layout region', () => {
    render(<App />);
    for (const id of [
      'toolbar',
      'viewport',
      'inspector',
      'status-bar',
      'combo-panel',
      'dialog-host',
    ]) {
      expect(screen.getByTestId(id)).toBeTruthy();
    }
  });

  it('keeps the combo panel inside the viewport area', () => {
    render(<App />);
    const area = screen.getByTestId('viewport').parentElement;
    expect(area?.contains(screen.getByTestId('combo-panel'))).toBe(true);
  });
});
