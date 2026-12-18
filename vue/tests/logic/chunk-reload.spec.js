import { describe, it, expect, vi } from 'vitest';
import { isChunkLoadError, reloadForNewDeploy } from '../../src/lib/chunk-reload.js';

function memoryStorage() {
  const data = {};
  return { getItem: k => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); } };
}

describe('chunk reload after a deploy', () => {
  it('recognises the failed lazy import in Safari, Chrome and Firefox wording', () => {
    expect(isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/Devices-abc.js'))).toBe(true);
    expect(isChunkLoadError(new TypeError('error loading dynamically imported module'))).toBe(true);
    expect(isChunkLoadError(new Error('Request failed with status 500'))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
  });

  it('reloads once, then not again within 30 s, so a missing chunk cannot loop', () => {
    const storage = memoryStorage();
    const location = { reload: vi.fn() };
    expect(reloadForNewDeploy(storage, location, 100000)).toBe(true);
    expect(reloadForNewDeploy(storage, location, 110000)).toBe(false);
    expect(location.reload).toHaveBeenCalledTimes(1);
    expect(reloadForNewDeploy(storage, location, 140001)).toBe(true);
    expect(location.reload).toHaveBeenCalledTimes(2);
  });

  it('does not reload without sessionStorage (no loop guard)', () => {
    const storage = { getItem: () => { throw new Error('denied'); }, setItem: () => {} };
    const location = { reload: vi.fn() };
    expect(reloadForNewDeploy(storage, location, 1)).toBe(false);
    expect(location.reload).not.toHaveBeenCalled();
  });
});
