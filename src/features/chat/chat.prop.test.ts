/** Property tests for the chat: how the network cuts a reply, how history arrives and what storage holds must not change what the person reads. */
import * as fc from 'fast-check';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mapMessages, type ConversationMessageRow } from './history';
import { renderMarkdown } from './markdown';
import { restore, useChat, type Message } from './store';
import { streamChat, type ChatEvent } from './stream';

afterEach(() => vi.unstubAllGlobals());

describe('a streamed reply', () => {
  const text = fc.string({ unit: 'grapheme' });
  const frame = fc.oneof(
    text.map((t): ChatEvent => ({ event: 'text_chunk', data: { text: t } })),
    fc.integer().map((n): ChatEvent => ({ event: 'conversation_info', data: { conversation_id: n } })),
    fc.record({ call_id: text, tool: text, success: fc.boolean() }).map((data): ChatEvent => ({ event: 'tool_call_end', data })),
  );

  it('gives the same events however the network cuts it, with LF or CRLF, and with keep-alive lines between', () => {
    return fc.assert(
      fc.asyncProperty(fc.array(frame, { maxLength: 5 }), text, fc.constantFrom('\n', '\r\n'), fc.boolean(), fc.array(fc.integer({ min: 1, max: 40 }), { minLength: 1, maxLength: 60 }), async (frames, reply, eol, alive, cuts) => {
        const events: ChatEvent[] = [...frames, { event: 'done', data: { response_text: reply } }];
        const bytes = new TextEncoder().encode(events.map((e) => `${alive ? `: ping${eol}${eol}` : ''}event: ${e.event}${eol}data: ${JSON.stringify(e.data)}${eol}${eol}`).join(''));
        const body = new ReadableStream<Uint8Array>({
          start(c) {
            for (let at = 0, i = 0; at < bytes.length; i++) {
              const size = cuts[i % cuts.length]!;
              c.enqueue(bytes.slice(at, at + size));
              at += size;
            }
            c.close();
          },
        });
        vi.stubGlobal('fetch', async () => new Response(body, { headers: { 'content-type': 'text/event-stream' } }));
        const got: ChatEvent[] = [];
        for await (const e of streamChat('https://api.test/chat', {}, new AbortController().signal)) got.push(e);
        expect(got).toEqual(events);
      }),
    );
  });
});

describe('an opened conversation', () => {
  const kind = fc.oneof(
    fc.record({ role: fc.constantFrom('user', 'assistant'), content: fc.constantFrom('', '  ', 'text', 'more') }),
    fc.record({ role: fc.constant('widget'), widget_name: fc.constantFrom('A', 'B', null), widget_data: fc.constant({ items: [] }) }),
    fc.record({ role: fc.constantFrom('tool_call', 'tool_result', 'new_role'), content: fc.constant('x') }),
  );
  const rows = fc.array(kind, { maxLength: 14 }).map((list) => list.map((r, i) => ({ id: i + 1, created_at: '2026-09-29T10:00:00Z', ...r })) as unknown as ConversationMessageRow[]);
  const sent: Message = { id: 'live', role: 'user', text: 'sent since', tools: [], widgets: [] };

  it('reads the same however its rows are split into pages, and keeps what was sent since at the end', () => {
    return fc.assert(
      fc.property(rows, fc.array(fc.nat({ max: 14 }), { maxLength: 4 }), (all, marks) => {
        const cuts = [...new Set([0, ...marks.filter((m) => m < all.length), all.length])].sort((a, b) => b - a);
        const pages = cuts.slice(1).map((from, i) => all.slice(from, cuts[i]));
        const first = pages.shift() ?? [];
        useChat.getState().openConversation(1, mapMessages(first), { rows: first, cursor: 'more' });
        useChat.setState((s) => ({ messages: [...s.messages, sent] }));
        for (const page of pages) useChat.getState().prependEarlier(page, 'more');
        expect(useChat.getState().messages).toEqual([...mapMessages(all), sent]);
      }),
    );
  });
});

describe('a stored chat', () => {
  it('of any shape opens as a valid one, and reads its own answer unchanged', () => {
    const message = fc.record({ id: fc.oneof(fc.string(), fc.integer()), role: fc.constantFrom('user', 'bot', 'system'), text: fc.oneof(fc.string(), fc.constant(null)), tools: fc.jsonValue(), widgets: fc.jsonValue() }, { requiredKeys: ['id'] });
    const chat = fc.record({ messages: fc.oneof(fc.jsonValue(), fc.array(fc.oneof(message, fc.jsonValue()), { maxLength: 5 })), conversationId: fc.jsonValue(), owner: fc.jsonValue() }, { requiredKeys: [] });
    return fc.assert(
      fc.property(fc.oneof(fc.jsonValue(), chat), (saved) => {
        const got = restore(saved);
        for (const m of got.messages) {
          expect(typeof m.id).toBe('string');
          expect(typeof m.text).toBe('string');
          expect(['user', 'bot']).toContain(m.role);
          expect(Array.isArray(m.tools) && Array.isArray(m.widgets)).toBe(true);
        }
        expect(got.conversationId === null || Number.isInteger(got.conversationId)).toBe(true);
        expect(got.owner === null || typeof got.owner === 'string').toBe(true);
        expect(restore(got)).toEqual(got);
      }),
    );
  });
});

describe('formatted replies', () => {
  it('hold only the few allowed tags, and links to web pages or this site', () => {
    const piece = fc.oneof(
      { weight: 3, arbitrary: fc.constantFrom('**', '*', '`', '[', ']', '(', ')', '\n', '- ', '1. ', '# ', '"', "'", '<', '>', '&', ' ', 'a', '/', '//', '\\', 'https://x.y', 'http://x.y', 'https://360ghar.com', '.x.y', '@x.y', 'javascript:alert(1)', 'data:text/html,', '<img src=x onerror=y>', '" onclick="z') },
      fc.string({ maxLength: 4 }),
    );
    const reply = fc.oneof(
      fc.array(piece, { maxLength: 25 }).map((a) => a.join('')),
      fc.tuple(fc.string({ maxLength: 5 }), fc.array(piece, { maxLength: 4 })).map(([label, to]) => `[${label}](${to.join('')})`),
    );
    // Marks inside an address stay part of the address.
    expect(renderMarkdown('**bold** [a](https://x.y/*b*/**c**/`d`)')).toBe('<p><strong>bold</strong> <a href="https://x.y/*b*/**c**/`d`" rel="noopener noreferrer" target="_blank">a</a></p>');
    return fc.assert(
      fc.property(reply, fc.boolean(), (md, headings) => {
        const html = renderMarkdown(md, headings);
        const allowed = /<\/?(?:p|strong|em|code|ul|ol|li|h[1-4]|a)>|<p class="chat-h">|<a href="[^"<>]*"(?: rel="noopener noreferrer" target="_blank")?>/g;
        expect(html.replace(allowed, '')).not.toMatch(/[<>"]/);
        for (const [, href, external] of html.matchAll(/<a href="([^"]*)"( rel="noopener)?/g)) {
          expect(href).toMatch(/^(https?:\/\/|\/(?![/\\]))/);
          // Every other site opens in its own tab, cut off from this page.
          if (!external) expect(href).toMatch(/^(https:\/\/360ghar\.com([/?#]|$)|\/)/);
        }
      }),
      { numRuns: 3000 },
    );
  });
});
