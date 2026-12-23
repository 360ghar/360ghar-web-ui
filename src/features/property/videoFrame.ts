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
  if (host === 'vimeo.com' && /^\/\d+$/.test(path)) src = 'https://player.vimeo.com/video' + path;
  if (host === 'player.vimeo.com' && /^\/video\/\d+$/.test(path)) src = 'https://player.vimeo.com' + path;
  return src ? { src, sandbox: 'allow-scripts allow-same-origin allow-presentation' } : fallback;
}
