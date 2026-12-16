import type { Locale } from '@/lib/i18n/locale';

/** Text of the "Create 360 tour" link, the call to action and the 360 Tours store badges. */
export type CreateTourCopy = {
  /** Text of the create link. */
  create: string;
  /** Heading of the call to action. */
  title: string;
  /** One line under the heading. */
  body: string;
  /** Accessible name of the store badge list. */
  getApp: string;
  /** Accessible name of the App Store badge link. */
  appStoreLabel: string;
  /** Accessible name of the Google Play badge link. */
  playLabel: string;
};

/** English and Hindi copy. TypeScript checks that both locales have all keys. No em dashes. */
export const CREATE_TOUR_COPY: Record<Locale, CreateTourCopy> = {
  en: {
    create: 'Create 360 tour',
    title: 'Make the 360° tour yourself',
    body: 'Use the 360 Tours app on your phone to shoot each room.',
    getApp: 'Get the 360 Tours app',
    appStoreLabel: 'Download 360 Tours on the App Store',
    playLabel: 'Get 360 Tours on Google Play',
  },
  hi: {
    create: '360° टूर बनाएँ',
    title: '360° टूर खुद बनाएँ',
    body: 'अपने फ़ोन पर 360 Tours ऐप से हर कमरे की फ़ोटो लें।',
    getApp: '360 Tours ऐप पाएँ',
    appStoreLabel: '360 Tours App Store पर डाउनलोड करें',
    playLabel: '360 Tours Google Play पर पाएँ',
  },
};
