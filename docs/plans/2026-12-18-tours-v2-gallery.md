# Tours v2 listing gallery

## Scope

The property API selects the current published tour. Use its `virtual_tour_url` in the gallery. Preserve third-party tour support and the first-party embed sandbox.

## Work and acceptance

1. Regenerate the OpenAPI snapshot and TypeScript types. Check that a valid external HTTPS URL works without a linked tour. When no valid external URL exists, use the public linked tour ID. Hide the gallery player button only when both are absent. Load the player only after a click. The two illustrated showcases use separately labeled links and never set the player badge.
2. Apply the same HTTPS URL check to video links, file players and frames. Reject credentials and nonstandard ports. Map known YouTube and Vimeo paths to dedicated player origins. Keep a single valid 10-digit hexadecimal Vimeo privacy hash from an unlisted link or player URL. Strip other player parameters. Give unrecognized video frames an opaque origin. Keep the existing sandbox for third-party tours so players such as Kuula can access their own origin. Block top navigation in both cases.
3. Run the frame tests, unit suite, lint, type check and Astro build. The Cloudflare prerender process must reach its random loopback address. Include IPv4 and IPv6 localhost in the proxy bypass list for local builds.
4. Keep the Cloudflare Worker exception for `/blueprint3d/*` in `public/_headers`. A Netlify rollback is incompatible with `/design-blueprint`. The global `X-Frame-Options: DENY` and `frame-ancestors 'none'` policies in `netlify.toml` prevent the design tool from framing its same-origin asset. Use a previous Worker version to keep the tool available.
5. Verify the first search and map page with the compact `/properties/cards` response. The backend resolves an eligible linked tour to `virtual_tour_url` before omitting `tour_id`. A later full response can have the ID alone. Confirm that the badge agrees and disappears after withdrawal.
