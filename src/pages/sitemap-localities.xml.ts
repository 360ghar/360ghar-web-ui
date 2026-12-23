import { localityEntries } from '@/features/feeds/data';
import { urlsetPages, xmlResponse } from '@/features/feeds/xml';

// The catalogue changes only at deploy. Keep the paginated dynamic route
// for any subsequent files, with the exact same partitioning and alternates.
export const prerender = true;
export const GET = () => xmlResponse(urlsetPages(localityEntries())[0]!);
