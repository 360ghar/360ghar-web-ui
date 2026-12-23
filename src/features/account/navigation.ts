export type TabId = 'overview' | 'favorites' | 'visits' | 'listings' | 'profile' | 'preferences' | 'notifications' | 'alerts' | 'security';

const ALIASES: Record<string, TabId> = {
  home: 'overview',
  overview: 'overview',
  favorites: 'favorites',
  favourites: 'favorites',
  fav: 'favorites',
  visits: 'visits',
  'my-properties': 'listings',
  properties: 'listings',
  listings: 'listings',
  profile: 'profile',
  details: 'profile',
  'account-details': 'profile',
  address: 'profile',
  preferences: 'preferences',
  'search-preferences': 'preferences',
  notifications: 'notifications',
  'notification-settings': 'notifications',
  alerts: 'alerts',
  'auction-alerts': 'alerts',
  'change-password': 'security',
  password: 'security',
  security: 'security',
};

/** Canonicalize old links and reject unknown sections, including inherited object keys. */
export function accountTab(url: URL): TabId {
  const value = url.searchParams.get('tab') ?? '';
  return Object.hasOwn(ALIASES, value) ? ALIASES[value]! : 'overview';
}

export function accountUrl(href: string, tab: TabId): URL {
  const url = new URL(href);
  if (tab === 'overview') url.searchParams.delete('tab');
  else url.searchParams.set('tab', tab);
  return url;
}
