/** Apply the same policy to the frame, the direct player and the external link. */
export function safeVideoUrl(input?: string | null) {
  if (!input) return undefined;
  try {
    const url = new URL(input);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return undefined;
    return url.href;
  } catch {
    return undefined;
  }
}

export function videoFrame(input: string) {
  const url = safeVideoUrl(input);
  const fallback = { src: url ?? 'about:blank', sandbox: 'allow-scripts allow-presentation' };
  if (!url) return fallback;
  const parsed = new URL(url);
  const host = parsed.hostname.replace(/^www\./, '');
  const path = parsed.pathname.replace(/\/$/, '');
  let src: string | undefined;
  let id: string | null | undefined;
  if (host === 'youtu.be') id = path.slice(1);
  if (host === 'youtube.com' && path === '/watch') id = parsed.searchParams.get('v');
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') id ??= /^\/embed\/([^/]+)$/.exec(path)?.[1];
  if (id && /^[\w-]{6,24}$/.test(id)) src = 'https://www.youtube-nocookie.com/embed/' + id;
  // Unlisted videos require the privacy hash. Accept exactly one source
  // (the share path or the player parameter), without passing other options.
  const vimeo = host === 'vimeo.com'
    ? /^\/(\d+)(?:\/([a-f\d]{10}))?$/i.exec(path)
    : host === 'player.vimeo.com' && /^\/video\/(\d+)$/.exec(path);
  if (vimeo) {
    const hashes = parsed.searchParams.getAll('h');
    if (vimeo[2]) hashes.push(vimeo[2]);
    const hash = hashes.length === 1 && /^[a-f\d]{10}$/i.test(hashes[0]!) ? hashes[0] : undefined;
    src = 'https://player.vimeo.com/video/' + vimeo[1] + (hash ? '?h=' + hash : '');
  }
  return src ? { src, sandbox: 'allow-scripts allow-same-origin allow-presentation' } : fallback;
}
