export default {
  entry: ['src/main.tsx'],
  project: ['**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts,css}'],
  includeEntryExports: true,
  // O knip só enxerga CSS com um compilador registrado; este devolve os @import do arquivo.
  compilers: { css: (texto) => [...texto.matchAll(/(?<=@)import[^;]+/g)].join('\n') },
}
