// Local-only origin for check-locality-replay.mjs and browser checks.
import { createServer } from 'node:http';
import amenities from '../src/features/localities/pilotAmenities.json' with { type: 'json' };

const mode = process.argv[2];
if (!['empty', '11', 'drift', 'error'].includes(mode)) throw new Error('Expected empty, 11, drift or error');
const home = {
  id: 11, property_type: 'apartment', title: 'Synthetic test apartment', bedrooms: 3,
  area_sqft: 1300, base_price: 10000000, locality: 'Sector 56', city: 'Gurugram', images: [],
  created_at: '2026-12-01T01:00:00Z',
};

createServer((req, res) => {
  const { pathname, searchParams } = new URL(req.url, 'http://127.0.0.1');
  const list = (items) => ({ items, total: items.length, limit: Number(searchParams.get('limit') ?? 12), has_more: false, next_cursor: null });
  let body = list([]);
  let status = 200;
  if (pathname === '/api/v1/content/manifest') body = { items: [], truncated: false };
  else if (pathname === '/api/v1/amenities') body = list(mode === 'drift' ? amenities.slice(1) : amenities);
  else if (pathname === '/api/v1/properties/landing-counts') body = [];
  else if (['/api/v1/properties', '/api/v1/properties/cards', '/api/v1/properties/locality-inventory'].includes(pathname)) {
    if (mode === 'error') status = 500;
    if (mode === '11') body = list([{ ...home, purpose: searchParams.get('purpose') ?? 'buy' }]);
  } else if (pathname !== '/api/v1/faqs/public') {
    status = 404;
    body = { detail: 'Unknown fixture route' };
  }
  res.writeHead(status, {
    'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json',
    'Cache-Control': status === 200 ? 'public, max-age=300' : 'no-store',
  });
  res.end(JSON.stringify(body));
}).listen(3961, '127.0.0.1');
