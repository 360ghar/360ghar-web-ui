# Tours v2 listing gallery

## Scope

The property API selects the current published tour. Use its `virtual_tour_url` in the gallery. Preserve third-party tour support and the first-party embed sandbox.

## Work and acceptance

1. Regenerate the OpenAPI snapshot and TypeScript types. Check that a listing without a published tour has no tour button and that a linked tour loads only after a click.
2. Apply the same HTTPS URL check to video links, file players and frames. Reject credentials and nonstandard ports. Map known YouTube and Vimeo paths to dedicated player origins. Give all other frames an opaque origin and block top navigation.
3. Run the frame tests, unit suite, lint, type check and Astro build. The Cloudflare prerender process must reach its random loopback address. Include IPv4 and IPv6 localhost in the proxy bypass list for local builds.
4. Keep the blueprint exception in the Worker header rules. Check this exception again before a Netlify rollback. This change leaves the hosting rules intact.
