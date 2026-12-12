// G4, G6, G7, G8 e G9: quem pode importar quem. Quem roda é `npm run gates`.
// O nome de cada regra é o ID que aparece na lista final.
const pacote = (nomes) => `(^|/)node_modules/(@types/)?(${nomes})(/|$)|^(${nomes})(/|$)`

module.exports = {
  forbidden: [
    {
      name: 'G4',
      severity: 'error',
      comment: 'http/ não fala com o banco: use um serviço',
      from: { path: '^api/src/http/' },
      to: { path: `^api/src/repositories/|${pacote('@prisma/client|\\.prisma/client')}` },
    },
    {
      name: 'G6',
      severity: 'error',
      comment: 'serviço não conhece HTTP: receba os dados prontos e lance erro de domínio',
      from: { path: '^api/src/services/' },
      to: { path: `^api/src/http/|${pacote('express|express-serve-static-core|multer')}` },
    },
    {
      name: 'G7',
      severity: 'error',
      comment: 'openai só em api/src/integrations/',
      from: { pathNot: '^api/src/integrations/' },
      to: { path: pacote('openai') },
    },
    {
      name: 'G8',
      severity: 'error',
      comment: 'o front não importa arquivos da API: declare o tipo em web/',
      from: { path: '^web/' },
      to: { path: '^api/' },
    },
    {
      name: 'G9',
      severity: 'error',
      comment: 'import circular',
      from: { path: '^(api|web)/src/' },
      to: { circular: true },
    },
  ],
  options: {
    // Sem isto, import só de tipo some na compilação e a G6 e a G8 não o veem.
    tsPreCompilationDeps: true,
    detectJSDocImports: true,
    doNotFollow: { path: 'node_modules' },
  },
}
