import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CREATE_TOUR_COPY } from './copy';
import { CreateTourCta, CreateTourLink, ToursAppStores } from './CreateTour';
import { TOURS_CREATE_BASE, type ToursStoreLinks } from './links';

const APP_STORE = 'https://apps.apple.com/in/app/360-tours/id1234567890';
const PLAY = 'https://play.google.com/store/apps/details?id=com.example.tours';

/** The links are always passed in, because the default comes from the local .env. */
const NONE: ToursStoreLinks = { ios: null, android: null };
const BOTH: ToursStoreLinks = { ios: APP_STORE, android: PLAY };

const count = (html: string, needle: string) => html.split(needle).length - 1;

describe('CREATE_TOUR_COPY', () => {
  it('has the plan copy in English and Hindi', () => {
    expect(CREATE_TOUR_COPY.en).toEqual({
      create: 'Create 360 tour',
      title: 'Make the 360° tour yourself',
      body: 'Use the 360 Tours app on your phone to shoot each room.',
      getApp: 'Get the 360 Tours app',
      appStoreLabel: 'Download 360 Tours on the App Store',
      playLabel: 'Get 360 Tours on Google Play',
    });
    expect(CREATE_TOUR_COPY.hi).toEqual({
      create: '360° टूर बनाएँ',
      title: '360° टूर खुद बनाएँ',
      body: 'अपने फ़ोन पर 360 Tours ऐप से हर कमरे की फ़ोटो लें।',
      getApp: '360 Tours ऐप पाएँ',
      appStoreLabel: '360 Tours App Store पर डाउनलोड करें',
      playLabel: '360 Tours Google Play पर पाएँ',
    });
  });

  it('has no em dash and no empty string', () => {
    for (const copy of Object.values(CREATE_TOUR_COPY)) {
      for (const value of Object.values(copy)) {
        expect(value).not.toContain('\u2014');
        expect(value.trim()).not.toBe('');
      }
    }
  });
});

describe('CreateTourLink', () => {
  it('links a property to its create URL in the same tab', () => {
    const html = renderToStaticMarkup(<CreateTourLink propertyId={42} locale="en" />);

    expect(html).toContain(`href="${TOURS_CREATE_BASE}/42"`);
    expect(html).toContain('class="link"');
    expect(html).toContain(CREATE_TOUR_COPY.en.create);
    expect(html).toContain('class="arrow"');
    expect(count(html, '<svg')).toBe(2);
    expect(html).not.toMatch(/\starget=/);
    expect(html).not.toMatch(/\srel=/);
  });

  it('uses new when there is no property', () => {
    const html = renderToStaticMarkup(<CreateTourLink propertyId={null} locale="en" />);

    expect(html).toContain(`href="${TOURS_CREATE_BASE}/new"`);
  });

  it('shows the Hindi text for hi', () => {
    const html = renderToStaticMarkup(<CreateTourLink propertyId={42} locale="hi" />);

    expect(html).toContain(CREATE_TOUR_COPY.hi.create);
    expect(html).not.toContain(CREATE_TOUR_COPY.en.create);
  });
});

describe('ToursAppStores', () => {
  it('renders nothing when both store links are unset', () => {
    const html = renderToStaticMarkup(<ToursAppStores locale="en" links={NONE} />);

    expect(html).toBe('');
  });

  it('renders only the Google Play badge when only android is set', () => {
    const html = renderToStaticMarkup(<ToursAppStores locale="en" links={{ ios: null, android: PLAY }} />);

    expect(count(html, '<a ')).toBe(1);
    expect(count(html, '<img')).toBe(1);
    expect(html).toContain(`href="${PLAY}"`);
    expect(html).toContain(`aria-label="${CREATE_TOUR_COPY.en.playLabel}"`);
    expect(html).toContain('src="/badges/google-play-en.png"');
    expect(html).toContain('width="443"');
    expect(html).not.toContain('app-store.svg');
  });

  it('uses the Hindi Google Play badge for hi', () => {
    const html = renderToStaticMarkup(<ToursAppStores locale="hi" links={{ ios: null, android: PLAY }} />);

    expect(html).toContain('src="/badges/google-play-hi.png"');
    expect(html).toContain('width="444"');
    expect(html).toContain(`aria-label="${CREATE_TOUR_COPY.hi.playLabel}"`);
    expect(html).toContain(`aria-label="${CREATE_TOUR_COPY.hi.getApp}"`);
  });

  it('renders only the App Store badge when only ios is set', () => {
    const html = renderToStaticMarkup(<ToursAppStores locale="en" links={{ ios: APP_STORE, android: null }} />);

    expect(count(html, '<img')).toBe(1);
    expect(html).toContain(`href="${APP_STORE}"`);
    expect(html).toContain(`aria-label="${CREATE_TOUR_COPY.en.appStoreLabel}"`);
    expect(html).toContain('src="/badges/app-store.svg"');
    expect(html).toContain('width="119.66"');
    expect(html).toContain('height="40"');
    expect(html).not.toContain('google-play');
  });

  it('renders both badges, Google Play first, in a labelled list', () => {
    const html = renderToStaticMarkup(<ToursAppStores locale="en" links={BOTH} />);

    expect(html).toMatch(new RegExp(`^<ul aria-label="${CREATE_TOUR_COPY.en.getApp}"`));
    expect(html).not.toContain('role=');
    expect(count(html, '<li>')).toBe(2);
    expect(count(html, '<a ')).toBe(2);
    expect(count(html, 'rel="noopener"')).toBe(2);
    expect(count(html, 'alt=""')).toBe(2);
    expect(count(html, 'loading="lazy"')).toBe(2);
    expect(html).not.toMatch(/\starget=/);
    expect(html.indexOf(CREATE_TOUR_COPY.en.playLabel)).toBeGreaterThan(-1);
    expect(html.indexOf(CREATE_TOUR_COPY.en.playLabel)).toBeLessThan(html.indexOf(CREATE_TOUR_COPY.en.appStoreLabel));
  });
});

describe('CreateTourCta', () => {
  it('renders a labelled section with the title, body and create link', () => {
    const html = renderToStaticMarkup(<CreateTourCta propertyId={42} locale="en" links={NONE} />);

    const labelledBy = /<section aria-labelledby="([^"]+)"/.exec(html)?.[1];
    expect(labelledBy).toBeTruthy();
    expect(html).toContain(`<h2 id="${labelledBy}"`);
    expect(html).toContain(CREATE_TOUR_COPY.en.title);
    expect(html).toContain(CREATE_TOUR_COPY.en.body);
    expect(html).toContain(`href="${TOURS_CREATE_BASE}/42"`);
  });

  it('keeps the create link and hides the badges when no store link is set', () => {
    const html = renderToStaticMarkup(<CreateTourCta propertyId={null} locale="en" links={NONE} />);

    expect(html).toContain(`href="${TOURS_CREATE_BASE}/new"`);
    expect(html).not.toContain('<ul');
    expect(html).not.toContain('<img');
  });

  it('shows the store badges when the links are set', () => {
    const html = renderToStaticMarkup(<CreateTourCta propertyId={42} locale="en" links={BOTH} />);

    expect(count(html, '<img')).toBe(2);
    expect(count(html, '<a ')).toBe(3);
  });

  it('stays flat: no card, border, shadow or primary button', () => {
    const html = renderToStaticMarkup(<CreateTourCta propertyId={42} locale="en" links={BOTH} />);

    expect(html).not.toMatch(/btn-primary|sheet|shadow|border|rounded/);
  });

  it('shows the Hindi copy for hi', () => {
    const html = renderToStaticMarkup(<CreateTourCta propertyId={42} locale="hi" links={NONE} />);

    for (const key of ['create', 'title', 'body'] as const) {
      expect(html).toContain(CREATE_TOUR_COPY.hi[key]);
      expect(html).not.toContain(CREATE_TOUR_COPY.en[key]);
    }
  });

  it('renders an h3 for headingLevel 3', () => {
    const html = renderToStaticMarkup(<CreateTourCta propertyId={42} locale="en" links={NONE} headingLevel={3} />);

    expect(html).toContain('<h3 ');
    expect(html).not.toContain('<h2');
  });
});

describe('CreateTour source', () => {
  // D11: a same-tab universal link needs a plain anchor. A click handler or a track() call is often lost.
  it('has no click handler, analytics call or new-tab target', () => {
    const code = readFileSync(resolve(__dirname, 'CreateTour.tsx'), 'utf8');

    expect(code).not.toMatch(/onClick|track\(|target=/);
  });
});
