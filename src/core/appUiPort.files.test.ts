import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppUiPort } from './appUiPort';

const port = createAppUiPort({ notify: () => {} });
const inputs = () => document.querySelectorAll<HTMLInputElement>('input[type=file]');

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('ui.pickFile', () => {
  it('clicks a file input with the accept list and resolves with the chosen file', async () => {
    const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
    const p = port.pickFile('.json');
    expect(click).toHaveBeenCalledTimes(1);
    const input = inputs()[0]!;
    expect(input.accept).toBe('.json');
    const file = new File(['x'], 'a.json');
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change'));
    await expect(p).resolves.toBe(file);
    expect(inputs()).toHaveLength(0);
  });

  it('keeps waiting through a cancel event, then resolves when the file arrives', async () => {
    vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
    const p = port.pickFile();
    const input = inputs()[0]!;
    input.dispatchEvent(new Event('cancel'));
    expect(inputs()).toHaveLength(1);
    const file = new File(['x'], 'a.json');
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change'));
    await expect(p).resolves.toBe(file);
  });

  it('resolves null for the older chooser when a newer one opens', async () => {
    vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
    const first = port.pickFile();
    void port.pickFile();
    await expect(first).resolves.toBeNull();
    expect(inputs()).toHaveLength(1);
  });
});

describe('ui.download', () => {
  it('clicks a download link named after the file and then removes it', () => {
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    let name = '';
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      name = this.download;
    });
    port.download('p.solid.json', '{}', 'application/json');
    expect(name).toBe('p.solid.json');
    expect(document.querySelector('a')).toBeNull();
  });
});
