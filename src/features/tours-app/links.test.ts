import { describe, expect, it } from 'vitest';
import { TOURS_CREATE_BASE, TOURS_STORE_LINKS, createTourUrl, readToursStoreLinks } from './links';

const APP_STORE = 'https://apps.apple.com/in/app/360-tours/id1234567890';
const PLAY = 'https://play.google.com/store/apps/details?id=com.example.tours';

describe('createTourUrl', () => {
  it('uses the fixed universal link origin', () => {
    expect(TOURS_CREATE_BASE).toBe('https://api.360ghar.com/tours/create');
  });

  it.each([
    [182, `${TOURS_CREATE_BASE}/182`],
    [1, `${TOURS_CREATE_BASE}/1`],
  ])('links property %s to its id', (id, url) => {
    expect(createTourUrl(id)).toBe(url);
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['0', 0],
    ['-3', -3],
    ['1.5', 1.5],
    ['NaN', Number.NaN],
    ['2**53', 2 ** 53],
  ])('uses new for %s', (_label, id) => {
    expect(createTourUrl(id)).toBe(`${TOURS_CREATE_BASE}/new`);
  });

  it('uses new when no argument is given', () => {
    expect(createTourUrl()).toBe(`${TOURS_CREATE_BASE}/new`);
  });

  it('never builds a custom-scheme link', () => {
    for (const id of [182, null, 0]) expect(createTourUrl(id)).toMatch(/^https:\/\/api\.360ghar\.com\/tours\/create\//);
  });
});

describe('readToursStoreLinks', () => {
  it('gives null for both when the vars are unset', () => {
    expect(readToursStoreLinks({})).toEqual({ ios: null, android: null });
  });

  it('gives null for both when the vars are empty', () => {
    expect(readToursStoreLinks({ PUBLIC_TOURS_APP_STORE_URL: '', PUBLIC_TOURS_PLAY_STORE_URL: '' })).toEqual({
      ios: null,
      android: null,
    });
  });

  it('gives null for both when the vars hold only whitespace', () => {
    expect(readToursStoreLinks({ PUBLIC_TOURS_APP_STORE_URL: '   ', PUBLIC_TOURS_PLAY_STORE_URL: '\t\n ' })).toEqual({
      ios: null,
      android: null,
    });
  });

  it('keeps valid https store URLs, trimmed', () => {
    expect(
      readToursStoreLinks({ PUBLIC_TOURS_APP_STORE_URL: `  ${APP_STORE}\n`, PUBLIC_TOURS_PLAY_STORE_URL: ` ${PLAY} ` }),
    ).toEqual({ ios: APP_STORE, android: PLAY });
  });

  it('reads each var on its own', () => {
    expect(readToursStoreLinks({ PUBLIC_TOURS_APP_STORE_URL: APP_STORE })).toEqual({ ios: APP_STORE, android: null });
    expect(readToursStoreLinks({ PUBLIC_TOURS_PLAY_STORE_URL: PLAY })).toEqual({ ios: null, android: PLAY });
  });

  it('drops http: URLs', () => {
    expect(
      readToursStoreLinks({
        PUBLIC_TOURS_APP_STORE_URL: APP_STORE.replace('https:', 'http:'),
        PUBLIC_TOURS_PLAY_STORE_URL: PLAY.replace('https:', 'http:'),
      }),
    ).toEqual({ ios: null, android: null });
  });

  it('drops look-alike hosts', () => {
    expect(
      readToursStoreLinks({
        PUBLIC_TOURS_APP_STORE_URL: 'https://apps.apple.com.evil.test/app/id1',
        PUBLIC_TOURS_PLAY_STORE_URL: 'https://play.google.com.evil.test/store/apps/details?id=x',
      }),
    ).toEqual({ ios: null, android: null });
    expect(
      readToursStoreLinks({
        PUBLIC_TOURS_APP_STORE_URL: 'https://evil.test/apps.apple.com',
        PUBLIC_TOURS_PLAY_STORE_URL: 'https://play.google.com@evil.test/',
      }),
    ).toEqual({ ios: null, android: null });
  });

  it('drops a store URL in the wrong slot', () => {
    expect(readToursStoreLinks({ PUBLIC_TOURS_APP_STORE_URL: PLAY, PUBLIC_TOURS_PLAY_STORE_URL: APP_STORE })).toEqual({
      ios: null,
      android: null,
    });
  });

  it('drops values that are not URLs', () => {
    expect(
      readToursStoreLinks({ PUBLIC_TOURS_APP_STORE_URL: 'not a url', PUBLIC_TOURS_PLAY_STORE_URL: 'apps.apple.com' }),
    ).toEqual({ ios: null, android: null });
    expect(readToursStoreLinks({ PUBLIC_TOURS_PLAY_STORE_URL: 'play.google.com/store/apps' })).toEqual({
      ios: null,
      android: null,
    });
  });
});

describe('TOURS_STORE_LINKS', () => {
  it('holds only null or an accepted store URL', () => {
    // The local .env can set the vars, so check the shape, not the values.
    const { ios, android } = TOURS_STORE_LINKS;
    if (ios !== null) expect(new URL(ios).hostname).toBe('apps.apple.com');
    if (android !== null) expect(new URL(android).hostname).toBe('play.google.com');
  });
});
