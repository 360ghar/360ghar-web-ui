import { describe, expect, it } from 'vitest';
import { flatImports } from '../flat-imports.mjs';

const { handler } = flatImports().renderChunk;
const chunk = (fileName, imports = [], isEntry = false) => ({ fileName, imports, isEntry });
const graph = (...list) => ({ chunks: Object.fromEntries(list.map((c) => [c.fileName, c])) });

describe('flatImports', () => {
  it('names the chunks behind the direct imports of an entry, after its own code', () => {
    const entry = chunk('a.js', ['b.js', 'c.js'], true);
    const meta = graph(entry, chunk('b.js', ['d.js']), chunk('c.js', ['d.js', 'e.js']), chunk('d.js', ['f.js']), chunk('e.js'), chunk('f.js'));
    expect(handler('code', entry, {}, meta).code).toBe('code\nimport "/d.js";import "/f.js";import "/e.js";');
  });

  it('survives a cycle and never imports the entry itself', () => {
    const entry = chunk('a.js', ['b.js'], true);
    expect(handler('code', entry, {}, graph(entry, chunk('b.js', ['c.js']), chunk('c.js', ['a.js', 'b.js']))).code).toBe('code\nimport "/c.js";');
  });

  it('leaves flat entries and shared chunks alone', () => {
    const entry = chunk('a.js', ['b.js'], true);
    const meta = graph(entry, chunk('b.js', ['c.js']), chunk('c.js'));
    expect(handler('code', chunk('b.js', ['c.js']), {}, meta)).toBeUndefined();
    expect(handler('code', chunk('x.js', ['c.js'], true), {}, meta)).toBeUndefined();
  });
});
