import { siteMetadata } from './siteMetadata.ts';

// Real logo asset (exists at public/assets/images/logo/logo.png). The old
// https://360ghar.com/logo.png URL 404s in GSC image crawls.
const ORGANIZATION_LOGO_URL = 'https://360ghar.com/assets/images/logo/logo.png';

// Real Estate focused structured data for LLM optimization
export const realEstateStructuredData = {
  // Organization schema for real estate company
  organization: {
    '@type': ['RealEstateAgent', 'Organization'],
    '@id': 'https://360ghar.com/#organization',
    name: '360Ghar',
    alternateName: ['360 Ghar', '360Ghar.com', 'Three Sixty Ghar', '३६०घर', '360 Ghar Hindi'],
    legalName: '360 Ghar',
    inLanguage: ['en-IN', 'hi-IN'],
    description: '360Ghar is a real estate platform for property search in Gurugram, India.',
    url: 'https://360ghar.com',
    logo: {
      '@type': 'ImageObject',
      url: ORGANIZATION_LOGO_URL,
      // The file is 2048x2048; declare its real size.
      width: 2048,
      height: 2048,
    },
    image: 'https://360ghar.com/og-image-home.jpg',
    telephone: siteMetadata.organization.telephone,
    email: siteMetadata.organization.email,
    foundingDate: '2025',
    foundingLocation: 'Gurgaon, Haryana, India',
    slogan: 'Property search in Gurugram.',
    keywords: 'real estate Gurgaon, property listings, property search',
    areaServed: [
      { '@type': 'City', name: 'Gurgaon', alternateName: 'Gurugram' },
      { '@type': 'State', name: 'Haryana' },
      { '@type': 'Country', name: 'India' },
    ],
    address: {
      '@type': 'PostalAddress',
      streetAddress: siteMetadata.organization.address.streetAddress,
      addressLocality: 'Gurgaon',
      addressRegion: 'Haryana',
      postalCode: '122001',
      addressCountry: 'IN',
    },
    geo: {
      '@type': 'GeoCoordinates',
      latitude: 28.4595,
      longitude: 77.0266,
    },
    sameAs: [
      'https://www.instagram.com/360ghar',
      'https://www.facebook.com/360ghar',
      'https://www.linkedin.com/company/360ghar',
      'https://twitter.com/360ghar',
      'https://www.youtube.com/@360ghar',
      'https://share.google/DgcLFqSyBgz7kBwKe',
    ],
    openingHoursSpecification: {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      opens: '09:00',
      closes: '21:00',
    },
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: '360Ghar Real Estate Services',
      itemListElement: [
        { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Property listings for sale in Gurugram', description: 'Browse property listings for sale in Gurugram.' } },
        { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Property listings for rent in Gurugram', description: 'Browse property listings for rent in Gurugram.' } },
        { '@type': 'Offer', itemOffered: { '@type': 'Service', name: '360° Virtual Property Tours', description: 'Some property listings include a 360° virtual tour.' } },
      ],
    },
  },

  // Website schema for search engines
  website: {
    '@type': 'WebSite',
    name: '360Ghar',
    alternateName: '360 Ghar',
    url: 'https://360ghar.com',
    description: 'Property listings and search in Gurugram, India.',
    inLanguage: ['en-IN', 'hi-IN'],
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: 'https://360ghar.com/properties?q={search_term_string}&city=gurgaon',
      },
      'query-input': 'required name=search_term_string',
    },
  },

  // Enhanced local business schema for better local SEO
  localBusiness: {
    '@context': 'https://schema.org',
    '@type': ['LocalBusiness', 'RealEstateAgent'],
    '@id': 'https://360ghar.com/#localbusiness',
    name: '360Ghar',
    image: [ORGANIZATION_LOGO_URL, siteMetadata.defaultOgImage],
    url: 'https://360ghar.com',
    telephone: siteMetadata.organization.telephone,
    priceRange: '₹₹',
    currenciesAccepted: 'INR',
    paymentAccepted: 'Cash, Credit Card, Bank Transfer',
    address: {
      '@type': 'PostalAddress',
      streetAddress: siteMetadata.organization.address.streetAddress,
      addressLocality: 'Gurgaon',
      addressRegion: 'Haryana',
      postalCode: '122001',
      addressCountry: 'IN',
    },
    geo: {
      '@type': 'GeoCoordinates',
      latitude: 28.4595,
      longitude: 77.0266,
    },
    openingHoursSpecification: [
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
        opens: '09:00',
        closes: '21:00',
      },
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['Saturday', 'Sunday'],
        opens: '10:00',
        closes: '20:00',
      },
    ],
    hasMap: 'https://maps.google.com/?q=360Ghar+Gurgaon',
    sameAs: [
      'https://www.instagram.com/360ghar',
      'https://www.facebook.com/360ghar',
      'https://www.linkedin.com/company/360ghar',
      'https://twitter.com/360ghar',
      'https://www.youtube.com/@360ghar',
      'https://share.google/DgcLFqSyBgz7kBwKe',
    ],
    areaServed: 'Gurgaon, Haryana, India',
  },

  // Knowledge Panel data for AI/LLM responses
  knowledgePanel: {
    alternateName: ['360Ghar', '360 Ghar', '360Ghar Real Estate'],
    sameAs: [
      'https://www.facebook.com/360ghar',
      'https://www.instagram.com/360ghar',
      'https://www.linkedin.com/company/360ghar',
    ],
    contactPoint: {
      '@type': 'ContactPoint',
      telephone: siteMetadata.organization.telephone,
      contactType: 'customer service',
      areaServed: 'IN',
      availableLanguage: ['English', 'Hindi'],
    },
    knowsAbout: [
      'Real Estate in Gurugram',
      'Property Buying in Delhi NCR',
      'Rental Properties India',
      'PG Accommodation Gurugram',
      'Virtual Property Tours',
      'Real Estate Technology',
      'Indian Property Market',
      'गुड़गाँव में संपत्ति',
      'Gurgaon mein property',
      'मकान खरीदना',
      'किराये पर मकान',
      'Flat rent Gurgaon',
      'DLF Gurgaon real estate',
      'Property listings India',
    ],
  },

  // Mobile Application schema for Property Management features
  mobileApplication: {
    '@type': 'MobileApplication',
    name: '360Ghar - Property Management & Search',
    applicationCategory: 'BusinessApplication',
    inLanguage: ['en-IN', 'hi-IN'],
    description: 'Property search and management tools for Android.',
    featureList: [
      'Financial Dashboard',
      'Tenant Management',
      'Maintenance Tracking',
      'Document Vault',
      'AI Property Search',
      '360° Virtual Tours on supported listings',
      'Visit Scheduling',
    ],
  },
};

/**
 * Career page FAQ structured data for Google rich results.
 */
export const careerFaqStructuredData = {
  '@type': 'FAQPage',
  mainEntity: [
    {
      '@type': 'Question',
      name: 'How do I apply for an internship at 360Ghar?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'To apply for an internship at 360Ghar, email your resume and a brief note about yourself to info@360ghar.com with the subject line mentioning the role you are interested in. Our team will review your application and get back to you.',
      },
    },
    {
      '@type': 'Question',
      name: 'What internships are available at 360Ghar?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: '360Ghar currently has two openings, Content Creator Intern and Real Estate Agent. All positions are based in Gurugram, Haryana and run for 2-6 months with the possibility of extension based on performance.',
      },
    },
    {
      '@type': 'Question',
      name: 'Are 360Ghar internships paid?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: '360Ghar internships offer hands-on mentorship, real product ownership, and direct guidance from the founding team. High-performing interns may receive extended opportunities or full-time offers. Contact info@360ghar.com for specific compensation details.',
      },
    },
    {
      '@type': 'Question',
      name: 'What is the duration of internships at 360Ghar?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Internships at 360Ghar typically last 2-6 months. Some roles may be extended based on performance and mutual fit. The real estate agent role specifically mentions an extendable duration.',
      },
    },
    {
      '@type': 'Question',
      name: 'Where are 360Ghar internships located?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'All 360Ghar internship positions are based in Gurugram (Gurgaon), Haryana, India. Interns work on-site from our Gurugram office for maximum collaboration and mentorship.',
      },
    },
    {
      '@type': 'Question',
      name: 'Can interns get full-time offers at 360Ghar?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Yes, high-performing interns at 360Ghar may receive extended opportunities or full-time offers. We value ownership and growth — interns who demonstrate impact and alignment with our mission are strongly considered for full-time roles.',
      },
    },
  ],
};
