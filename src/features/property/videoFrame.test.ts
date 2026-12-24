import { expect, it } from 'vitest';
import { safeVideoUrl, videoFrame } from './videoFrame';

it('isolates generic video frames and spoofed provider hosts', () => {
  for (const url of ['https://media.example/watch', 'https://fakevimeo.com/123', 'https://example.org/?youtube.com/watch?v=abcdef']) {
    expect(videoFrame(url)).toEqual({ src: url, sandbox: 'allow-scripts allow-presentation' });
  }
  expect(videoFrame('javascript:alert(1)').src).toBe('about:blank');
});
it('maps known video hosts to fixed player URLs without top navigation', () => {
  expect(videoFrame('https://www.youtube.com/watch?v=abcde-fg').src).toBe('https://www.youtube-nocookie.com/embed/abcde-fg');
  expect(videoFrame('https://vimeo.com/123').src).toBe('https://player.vimeo.com/video/123');
  expect(videoFrame('https://youtu.be/abcde-fg').sandbox).not.toContain('top-navigation');
});
it('validates the direct player and link before selecting a media mode', () => {
  for (const url of ['https://user@example.com/a.mp4', 'data:text/html,test', 'javascript:open(1)', 'http://example.org/', '//example.com', 'https://example.org:1234/']) {
    expect(safeVideoUrl(url)).toBeUndefined();
  }
  expect(safeVideoUrl(' https://example.org/a.mp4?sig=x ')).toBe('https://example.org/a.mp4?sig=x');
});
it('accepts canonical embeds and trailing slashes without forwarding player parameters', () => {
  for (const url of ['https://youtu.be/abcde-fg/', 'https://www.youtube-nocookie.com/embed/abcde-fg?x=1', 'https://www.youtube.com/embed/abcde-fg']) {
    expect(videoFrame(url).src).toBe('https://www.youtube-nocookie.com/embed/abcde-fg');
  }
  expect(videoFrame('https://player.vimeo.com/video/123/?x=1').src).toBe('https://player.vimeo.com/video/123');
});

it.each([
  'https://player.vimeo.com/video/123456789?h=913062c8ff',
  'https://player.vimeo.com/video/123456789/?autoplay=1&h=913062c8ff&utm_id=2#watch',
  'https://www.vimeo.com/123456789/913062c8ff/?share=copy',
  'https://vimeo.com/123456789?h=913062c8ff&tracking=off',
])('preserves one Vimeo privacy hash and strips unrelated options from %s', (url) => {
  expect(videoFrame(url)).toEqual({
    src: 'https://player.vimeo.com/video/123456789?h=913062c8ff',
    sandbox: 'allow-scripts allow-same-origin allow-presentation',
  });
});

it.each([
  'https://player.vimeo.com/video/123?h=913062c8ff&h=913062c8ff',
  'https://vimeo.com/123/913062c8ff?h=0000000000',
  'https://player.vimeo.com/video/123?h=913062c8fg',
  'https://player.vimeo.com/video/123?h=913062c8ff%26autoplay%3D1',
  'https://player.vimeo.com/video/123?h=913062c8f',
  'https://vimeo.com/123?h=913062c8fff',
])('drops malformed or ambiguous Vimeo privacy hashes from %s', (url) => {
  expect(videoFrame(url).src).toBe('https://player.vimeo.com/video/123');
});
