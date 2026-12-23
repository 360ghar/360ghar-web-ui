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
