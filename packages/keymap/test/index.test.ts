import { describe, expect, it } from 'vitest';
import { VERSION } from '../src/index.js';

describe('@solid/keymap', () => {
  it('exports VERSION', () => {
    expect(VERSION).toBe('0.0.0');
  });
});
