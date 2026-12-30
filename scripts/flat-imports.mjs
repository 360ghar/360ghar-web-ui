// Rolldown has no hoistTransitiveImports (Rollup does this by default): without it the
// browser learns of a chunk only after the chunk above it arrived, up to four round
// trips before an island works. Each entry names its whole static graph instead. The
// added imports come last, so the modules still run in the same order.
export function flatImports() {
  return {
    name: 'flat-imports',
    applyToEnvironment: (environment) => environment.name === 'client',
    renderChunk: {
      order: 'post',
      handler(code, chunk, _options, { chunks }) {
        if (!chunk.isEntry) return;
        const graph = new Set();
        const add = (file) => chunks[file]?.imports.forEach((next) => {
          if (graph.has(next)) return;
          graph.add(next);
          add(next);
        });
        add(chunk.fileName);
        const added = [...graph].filter((file) => file !== chunk.fileName && !chunk.imports.includes(file));
        if (!added.length) return;
        return { code: code + '\n' + added.map((file) => `import ${JSON.stringify('/' + file)};`).join(''), map: null };
      },
    },
  };
}
