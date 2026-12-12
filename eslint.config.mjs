// G2 (lint), G5 (variável de ambiente só em config/) e as regras próprias G11 e G12 (docs/regras-proprias/).
// Quem roda é `npm run gates`.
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

// G11: cada cópia tem as próprias portas; endereço escrito no código faz uma cópia falar com a outra.
const endereco = '/localhost|127\\.0\\.0\\.1|0\\.0\\.0\\.0|\\[::1\\]|:\\x2f\\x2f[^\\x2f]*:\\d{2,5}/i'
const semEnderecoFixo = proibe('G11: endereço e porta vêm de config/', [
  `Literal[value=${endereco}]`,
  `TemplateElement[value.raw=${endereco}]`,
  "CallExpression[callee.property.name='listen'] > Literal.arguments:first-child",
  'VariableDeclarator[id.name=/^porta?$|^PORTA?$|[a-z0-9]Porta?$|_PORTA?$/] > Literal.init[raw=/^.?\\d+.?$/]',
  'VariableDeclarator[id.name=/^porta?$|^PORTA?$|[a-z0-9]Porta?$|_PORTA?$/] > LogicalExpression.init > Literal.right[raw=/^.?\\d+.?$/]',
  'AssignmentPattern[left.name=/^porta?$|^PORTA?$|[a-z0-9]Porta?$|_PORTA?$/] > Literal.right[raw=/^.?\\d+.?$/]',
  'Property[key.name=/^porta?$|^PORTA?$|[a-z0-9]Porta?$|_PORTA?$/] > Literal.value[raw=/^.?\\d+.?$/]',
])

// G12: um só cliente do Prisma por processo, criado em repositories/prisma.ts. Tipo (`import type`) pode.
const semPrismaClient = proibe('G12: use o prisma de api/src/repositories/prisma.ts', [
  "ImportDeclaration[importKind!='type'] > ImportSpecifier[importKind!='type'][imported.name='PrismaClient']",
  "ExportNamedDeclaration[exportKind!='type'] > ExportSpecifier[exportKind!='type'][local.name='PrismaClient']",
  "NewExpression[callee.name='PrismaClient']",
  "MemberExpression[property.name='PrismaClient']",
  "MemberExpression[property.value='PrismaClient']",
  "ObjectPattern > Property[key.name='PrismaClient']",
])

const regras = (...listas) => ({ 'no-restricted-syntax': ['error', ...listas.flat()] })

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
  // A última entrada que casa com o arquivo vale sozinha, então cada uma repete o que precisa.
  { files: ['api/src/**'], rules: regras(semProcessEnv, semEnderecoFixo, semPrismaClient) },
  { files: ['api/src/services/**'], rules: regras(semProcessEnv, semEnderecoFixo, semPrismaClient, semExpressGlobal) },
  { files: ['api/src/config/**'], rules: regras(semPrismaClient) },
  { files: ['api/src/repositories/prisma.ts'], rules: regras(semProcessEnv, semEnderecoFixo) },
  { files: ['web/src/**'], ignores: ['web/src/config/**'], rules: regras(semImportMetaEnv, semEnderecoFixo) },
)
