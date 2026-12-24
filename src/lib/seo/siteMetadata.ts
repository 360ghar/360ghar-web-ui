/** Site identity and organisation data for JSON-LD, llms.txt and the contact page. */
export const siteMetadata = {
  siteUrl: 'https://360ghar.com',
  siteName: '360Ghar',
  defaultOgImage: 'https://360ghar.com/og-image-home.jpg', // updated based on the required schema
  organization: {
    name: '360Ghar',
    email: 'info@360ghar.com',
    telephone: '+91-9999900876',
    address: {
      streetAddress: 'Sector 50, Gurugram',
      addressLocality: 'Gurgaon',
      addressRegion: 'Haryana',
      postalCode: '122001',
      addressCountry: 'IN',
    },
  },
};

/** An absolute URL for a path. Absolute input is returned as it is. */
export const absoluteUrl = (urlOrPath?: string | null): string => {
  if (!urlOrPath) return siteMetadata.siteUrl;
  try {
    // If already absolute
    new URL(urlOrPath);
    return urlOrPath;
  } catch {
    return `${siteMetadata.siteUrl.replace(/\/$/, '')}/${String(urlOrPath).replace(/^\//, '')}`;
  }
};
