import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';

const source = readFileSync(new URL('../public/robots.txt', import.meta.url), 'utf8');
const undelayed = ['Googlebot', 'Google-Extended', 'GoogleOther'];
const delayed = [
  'OAI-SearchBot', 'GPTBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot',
  'Claude-User', 'Bingbot', 'Applebot', 'PerplexityBot', 'Perplexity-User',
  'CCBot', 'Bytespider', 'PetalBot', 'Applebot-Extended', 'Meta-ExternalAgent',
  'Amazonbot', 'CohereBot', 'YouBot', 'KagiBot', '*',
];
const privatePaths = ['/admin/', '/api/', '/checkout/', '/cart/', '/styleguide'];
const publicPaths = ['/', '/.well-known/', '/openapi.json', '/llms.txt', '/llms-full.txt', '/data/llm-feed.json'];

function groupsOf(text) {
  const groups = [];
  for (const raw of text.split(/\r?\n/)) {
    const match = /^([\w-]+)\s*:\s*(.*)$/.exec(raw.split('#', 1)[0].trim());
    if (!match) continue;
    const [, field, value] = match;
    const name = field.toLowerCase();
    let group = groups.at(-1);
    if (name === 'user-agent') {
      // Consecutive agent records share rules; an agent after rules starts a new group.
      if (!group || group.rules.length) groups.push(group = { agents: [], rules: [] });
      group.agents.push(value.toLowerCase());
    } else if (group && ['allow', 'disallow', 'crawl-delay'].includes(name)) {
      group.rules.push([name, value]);
    }
  }
  return groups;
}

function checkPolicy(text) {
  const groups = groupsOf(text);
  for (const agent of [...undelayed, ...delayed]) {
    const matches = groups.filter(group => group.agents.includes(agent.toLowerCase()));
    assert.equal(matches.length, 1, agent + ': expected one explicit group');
    const values = name => matches[0].rules.filter(([key]) => key === name).map(([, value]) => value);
    for (const path of privatePaths) assert.ok(values('disallow').includes(path), agent + ': missing restriction ' + path);
    for (const path of publicPaths) assert.ok(values('allow').includes(path), agent + ': missing public path ' + path);
    assert.deepEqual(values('crawl-delay'), undelayed.includes(agent) ? [] : ['10'], agent);
  }
}

test('every configured crawler explicitly keeps public paths, restrictions and timing', () => checkPolicy(source));

test('a premature Allow inside adjacent agent records cannot hide a missing restriction', () => {
  const mutated = source.replace('User-agent: GPTBot', 'Allow: /\nUser-agent: GPTBot');
  assert.notEqual(mutated, source);
  assert.throws(() => checkPolicy(mutated), /OAI-SearchBot: missing restriction \/admin\//);
});

test('removing a named crawler cannot silently rely on the wildcard', () => {
  const mutated = source.replace(/^User-agent: Bingbot\r?\n/m, '');
  assert.throws(() => checkPolicy(mutated), /Bingbot: expected one explicit group/);
});
