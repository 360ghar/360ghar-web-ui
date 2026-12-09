import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'vitest';
const source = readFileSync(new URL('../public/robots.txt', import.meta.url),'utf8');
const groups = source.trim().split(/\n\s*\n/).filter(x=>x.includes('User-agent:'));
for (const g of groups) test(g.split('\n')[0],()=>{
  for (const path of ['/admin/', '/api/', '/checkout/', '/cart/', '/styleguide']) assert.ok(g.split('\n').includes('Disallow: '+path));
  for (const path of ['/', '/llms.txt','/data/llm-feed.json','/.well-known/']) assert.ok(g.split('\n').includes('Allow: '+path));
});
test('wildcard and named crawlers retain their timing policies',()=>{
 assert.ok(groups.find(g=>g.includes('User-agent: *')).includes('Crawl-delay: 10'));
 assert.ok(!groups.find(g=>g.includes('User-agent: Googlebot')).includes('Crawl-delay:'));
});
