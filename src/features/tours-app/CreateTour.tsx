import { useId } from 'react';
import type { Locale } from '@/lib/i18n/locale';
import { Icon } from '@/ui/icons/Icon';
import { CREATE_TOUR_COPY } from './copy';
import { TOURS_STORE_LINKS, createTourUrl, type ToursStoreLinks } from './links';

/**
 * The "Create 360 tour" link: a plain anchor to the universal link, in the same tab.
 * A universal link opens the 360 Tours app only from a real link click, so this anchor has no
 * handler and no new-tab attribute (D6, D11). PostHog autocapture records the click.
 */
export function CreateTourLink({ propertyId, locale }: { propertyId: number | null; locale: Locale }) {
  return (
    <a className="link" href={createTourUrl(propertyId)}>
      <Icon name="tour" size={16} />
      {CREATE_TOUR_COPY[locale].create}
      <Icon name="arrow-up-right" size={14} className="arrow" />
    </a>
  );
}

type Badge = { key: string; href: string; label: string; src: string; width: number; height: number };

/**
 * The official store badges of the 360 Tours app, only for the store links that are set (D7, D13).
 * The artwork and sizes are the same as in src/ui/StoreBadges.astro: Google Play first, 44 px tall.
 * Apple has no Hindi badge, so both locales use the English App Store badge.
 */
export function ToursAppStores({ locale, links = TOURS_STORE_LINKS }: { locale: Locale; links?: ToursStoreLinks }) {
  const t = CREATE_TOUR_COPY[locale];
  const badges: Badge[] = [];
  if (links.android) {
    const hi = locale === 'hi';
    badges.push({ key: 'play', href: links.android, label: t.playLabel, src: `/badges/google-play-${hi ? 'hi' : 'en'}.png`, width: hi ? 444 : 443, height: 132 });
  }
  if (links.ios) {
    badges.push({ key: 'ios', href: links.ios, label: t.appStoreLabel, src: '/badges/app-store.svg', width: 119.66, height: 40 });
  }
  if (badges.length === 0) return null;
  return (
    <ul aria-label={t.getApp} className="flex flex-wrap items-center gap-3">
      {badges.map((b) => (
        <li key={b.key}>
          <a href={b.href} rel="noopener" aria-label={b.label}>
            <img src={b.src} width={b.width} height={b.height} alt="" className="block h-11 w-auto" loading="lazy" decoding="async" />
          </a>
        </li>
      ))}
    </ul>
  );
}

type CtaProps = {
  propertyId: number | null;
  locale: Locale;
  /** Defaults to the build-time store links. */
  links?: ToursStoreLinks;
  /** Use 3 inside a section that already has an h2. */
  headingLevel?: 2 | 3;
};

/**
 * A flat call to action for owners: heading, one line, the create link and the store badges.
 * It uses link styles only, so the view keeps its one primary button (D8). The create link shows
 * also when no store link is set (D7).
 */
export function CreateTourCta({ propertyId, locale, links = TOURS_STORE_LINKS, headingLevel = 2 }: CtaProps) {
  const id = useId();
  const t = CREATE_TOUR_COPY[locale];
  const Heading = headingLevel === 3 ? 'h3' : 'h2';
  return (
    <section aria-labelledby={id} className="grid justify-items-start gap-2">
      <Heading id={id} className="font-display text-xl">
        {t.title}
      </Heading>
      <p className="text-ink-800">{t.body}</p>
      <CreateTourLink propertyId={propertyId} locale={locale} />
      <ToursAppStores locale={locale} links={links} />
    </section>
  );
}
