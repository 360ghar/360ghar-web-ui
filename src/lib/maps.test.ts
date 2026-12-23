import { afterEach, expect, it, vi } from 'vitest';
import { importLibrary } from './maps';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it('requires configuration before using a preloaded Maps SDK', async () => {
  const load = vi.fn(async () => ({}));
  vi.stubGlobal('google', { maps: { importLibrary: load } });
  vi.stubEnv('PUBLIC_GOOGLE_MAPS_API_KEY', '');
  await expect(importLibrary('places')).rejects.toThrow('PUBLIC_GOOGLE_MAPS_API_KEY');
  expect(load).not.toHaveBeenCalled();
  vi.stubEnv('PUBLIC_GOOGLE_MAPS_API_KEY', 'test');
  await importLibrary('maps');
  expect(load).toHaveBeenCalledWith('maps');
});
