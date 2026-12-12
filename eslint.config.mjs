// G2 (lint) e G5 (variável de ambiente só em config/). Quem roda é `npm run gates`.
import tseslint from 'typescript-eslint'

// Barra a leitura direta e os desvios: qualquer uso de `process` que não seja `process.algumaCoisa`
// (apelido, desestruturação, argumento, cast) esconderia a leitura do env.
const proibe = (mensagem, seletores) => seletores.map((selector) => ({ selector, message: mensagem }))

const semProcessEnv = proibe('G5: process.env só pode aparecer em api/src/config/', [
  "MemberExpression[object.name='process'][property.name='env']",
  "MemberExpression[object.name='process'][computed=true]",
  "MemberExpression:matches([property.name='process'], [property.value='process'])[object.name=/^(globalThis|global)$/]",
  ":not(MemberExpression, Property, MethodDefinition, PropertyDefinition, TSPropertySignature, TSMethodSignature, FunctionDeclaration, FunctionExpression, ArrowFunctionExpression) > Identifier[name=/^(process|globalThis|global)$/]",
  "Property > Identifier.value[name=/^(process|globalThis|global)$/]",
  "ArrowFunctionExpression > Identifier.body[name='process']",
  ":matches(ImportDeclaration, ExportNamedDeclaration, ExportAllDeclaration, ImportExpression)[source.value=/^(node:)?process$/]",
  "CallExpression[callee.name='require'][arguments.0.value=/^(node:)?process$/]",
])

const semImportMetaEnv = proibe('G5: import.meta.env só pode aparecer em web/src/config/', [
  "MemberExpression[object.type='MetaProperty'][property.name='env']",
  "MemberExpression[object.type='MetaProperty'][computed=true]",
  ':not(MemberExpression) > MetaProperty',
])

// Os tipos globais do Express (Express.Request, Express.Multer.File) não passam por import, então a G6 do dependency-cruiser não os vê.
const semExpressGlobal = proibe('G6: serviço não usa tipos do Express', ["TSQualifiedName > Identifier.left[name='Express']"])

export default tseslint.config(
  { ignores: ['api/dist/', 'web/dist/'] },
  {
    files: ['**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}'],
    extends: [tseslint.configs.recommended],
    // Comentário no código não desliga regra.
    linterOptions: { noInlineConfig: true },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { args: 'after-used', argsIgnorePattern: '^_', caughtErrors: 'all' }],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': ['error', { 'ts-expect-error': true, 'ts-ignore': true, 'ts-nocheck': true }],
      // Comentários que desligariam o lint ou o knip (G10).
      'no-warning-comments': ['error', { terms: ['eslint-disable', '@public'], location: 'anywhere' }],
    },
  },
  { files: ['api/src/**'], ignores: ['api/src/config/**'], rules: { 'no-restricted-syntax': ['error', ...semProcessEnv] } },
  { files: ['api/src/services/**'], rules: { 'no-restricted-syntax': ['error', ...semProcessEnv, ...semExpressGlobal] } },
  { files: ['web/src/**'], ignores: ['web/src/config/**'], rules: { 'no-restricted-syntax': ['error', ...semImportMetaEnv] } },
)
