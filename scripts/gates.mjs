#!/usr/bin/env node
// Roda todos os gates, sem parar na primeira falha, e termina com uma linha por violação: `ID arquivo  detalhe`.
// Uso: node scripts/gates.mjs [--hook]   (--hook: só tipos, lint e imports, para o commit ser rápido)
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const HOOK = process.argv.includes('--hook')
const PASTAS = ['api', 'web']

const violacoes = []
const anota = (id, arquivo, detalhe) => violacoes.push({ id, arquivo, detalhe: String(detalhe).split('\n')[0].trim() })
const relativo = (arquivo) => path.relative(ROOT, arquivo).split(path.sep).join('/')

function roda(pasta, bin, args) {
  const exe = path.join(ROOT, pasta, 'node_modules', '.bin', bin)
  return new Promise((resolve) => {
    execFile(exe, args, { cwd: ROOT, maxBuffer: 256 * 1024 * 1024 }, (erro, stdout, stderr) =>
      resolve({ codigo: erro ? (erro.code ?? 1) : 0, stdout, stderr: stderr || (erro?.message ?? '') }),
    )
  })
}

// Ferramenta que quebra não pode passar por gate verde.
function leJson(r, ferramenta) {
  try {
    return JSON.parse(r.stdout)
  } catch {
    throw new Error(`${ferramenta} não terminou: ${(r.stderr || r.stdout).trim().split('\n')[0]}`)
  }
}

async function tipos() {
  for (const pasta of PASTAS) {
    const r = await roda(pasta, 'tsc', ['--noEmit', '--pretty', 'false', '-p', pasta])
    const erros = [...r.stdout.matchAll(/^(\S.*?)\((\d+),\d+\): error (TS\d+: .*)$/gm)]
    for (const [, arquivo, linha, msg] of erros) anota('G1', arquivo, `linha ${linha}: ${msg}`)
    if (r.codigo !== 0 && erros.length === 0) throw new Error(`tsc em ${pasta}/ não terminou: ${(r.stdout || r.stderr).trim()}`)
  }
}

async function lint() {
  const r = await roda('.', 'eslint', [...PASTAS, '--format', 'json', '--max-warnings', '0'])
  for (const { filePath, messages } of leJson(r, 'eslint')) {
    for (const m of messages) {
      // no-restricted-syntax traz o ID da regra no começo da mensagem; o resto é lint comum.
      const [, id, texto] = m.message.match(/^(G\d+): (.*)/s) ?? [null, 'G2', m.message]
      anota(id, relativo(filePath), `linha ${m.line ?? 0}: ${texto}`)
    }
  }
}

async function testes() {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'balcao-gates-'))
  const saida = path.join(pasta, 'vitest.json')
  const r = await roda('api', 'vitest', ['run', '--root', 'api', '--reporter', 'json', '--outputFile', saida, '--allowOnly=false'])
  if (fs.existsSync(saida)) r.stdout = fs.readFileSync(saida, 'utf8')
  fs.rmSync(pasta, { recursive: true, force: true })
  const antes = violacoes.length
  for (const suite of leJson(r, 'vitest').testResults) {
    const ruins = suite.assertionResults.filter((t) => t.status !== 'passed')
    for (const t of ruins) anota('G3', relativo(suite.name), `${t.fullName}: ${t.failureMessages?.[0] ?? `não rodou (${t.status})`}`)
    if (suite.status !== 'passed' && ruins.length === 0) anota('G3', relativo(suite.name), suite.message || 'o arquivo não rodou')
  }
  if (r.codigo !== 0 && violacoes.length === antes) throw new Error(`vitest saiu com código ${r.codigo}: ${r.stderr.trim()}`)
}

async function imports() {
  const r = await roda('.', 'depcruise', [...PASTAS, '--config', '.dependency-cruiser.cjs', '--output-type', 'json'])
  const { summary } = leJson(r, 'dependency-cruiser')
  if (!summary.totalCruised) throw new Error('dependency-cruiser não leu nenhum arquivo')
  for (const v of summary.violations) {
    if (v.rule.name !== 'G9') {
      anota(v.rule.name, v.from, `importa ${v.to}`)
      continue
    }
    const ciclo = [...new Set([v.from, ...v.cycle.map((c) => c.name)])]
    for (const arquivo of ciclo) anota('G9', arquivo, `import circular: ${[...ciclo].sort().join(', ')}`)
  }
}

// O knip não acusa tipo exportado que só aparece na assinatura de outro export do mesmo arquivo.
function tiposSoDoArquivo(pasta) {
  const arquivos = fs
    .readdirSync(path.join(ROOT, pasta, 'src'), { recursive: true })
    .filter((f) => /\.[cm]?tsx?$/.test(f))
    .map((f) => ({ nome: `${pasta}/src/${f.split(path.sep).join('/')}`, texto: fs.readFileSync(path.join(ROOT, pasta, 'src', f), 'utf8') }))
  for (const { nome, texto } of arquivos) {
    for (const [, tipo] of texto.matchAll(/^export (?:declare )?(?:type|interface) (\w+)/gm)) {
      const usado = arquivos.some((a) => a.nome !== nome && new RegExp(`\\b${tipo}\\b`).test(a.texto))
      if (!usado) anota('G10', nome, `tipo exportado sem uso: ${tipo}`)
    }
  }
}

async function codigoMorto() {
  PASTAS.forEach(tiposSoDoArquivo)
  const tiposDeProblema = {
    files: 'arquivo sem uso',
    exports: 'export sem uso',
    types: 'tipo exportado sem uso',
    enumMembers: 'membro de enum sem uso',
    namespaceMembers: 'membro de namespace sem uso',
    duplicates: 'export duplicado',
    dependencies: 'dependência sem uso',
    devDependencies: 'dependência de desenvolvimento sem uso',
  }
  for (const pasta of PASTAS) {
    const r = await roda('.', 'knip', ['--directory', pasta, '--reporter', 'json', '--no-progress'])
    for (const item of leJson(r, `knip em ${pasta}/`).issues) {
      for (const [tipo, texto] of Object.entries(tiposDeProblema)) {
        for (const p of item[tipo] ?? []) {
          const nome = [p].flat().map((x) => x.name).join(', ')
          anota('G10', `${pasta}/${item.file}`, tipo === 'files' ? texto : `${texto}: ${nome}`)
        }
      }
    }
  }
}

const gates = [
  ['tipos (G1)', tipos, true],
  ['lint (G2, G5, G11, G12)', lint, true],
  ['testes (G3)', testes, false],
  ['imports (G4, G6, G7, G8, G9)', imports, true],
  ['código morto (G10)', codigoMorto, false],
].filter(([, , noHook]) => !HOOK || noHook)

for (const pasta of ['.', ...PASTAS]) {
  if (!fs.existsSync(path.join(ROOT, pasta, 'node_modules'))) {
    console.error('Faltam dependências. Rode `npm run up` antes dos gates.')
    process.exit(1)
  }
}

const quebras = []
await Promise.all(
  gates.map(async ([nome, gate]) => {
    const inicio = Date.now()
    try {
      await gate()
    } catch (erro) {
      quebras.push(`${nome}: ${erro.message}`)
    }
    console.log(`rodou ${nome} em ${((Date.now() - inicio) / 1000).toFixed(1)}s`)
  }),
)

const ordem = new Intl.Collator('pt-BR', { numeric: true })
const lista = [...new Set(violacoes.map((v) => `${v.id} ${v.arquivo}  ${v.detalhe}`))].sort(ordem.compare)

if (quebras.length) console.error(`\nFerramenta que não terminou:\n${quebras.join('\n')}`)
if (lista.length) console.log(`\nViolações (${lista.length}):\n${lista.join('\n')}`)
if (quebras.length || lista.length) process.exit(1)
console.log(HOOK ? '\nHook passou (tipos, lint e imports). Testes e código morto só em `npm run gates`.' : '\nTodos os gates passaram.')
