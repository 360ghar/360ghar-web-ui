import { staticEntries } from '@/features/feeds/data';
import { urlsetPages, xmlResponse } from '@/features/feeds/xml';

export const prerender = true;
export const GET = () => xmlResponse(urlsetPages(staticEntries())[0]!);
