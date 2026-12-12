#!/usr/bin/env node
// Sobe e derruba uma cópia do Balcão (clone ou worktree) sem conflitar com outras cópias.
// Uso: node scripts/ambiente.mjs up | down [--clean [--sim]]
// Estado da cópia (portas, PIDs, logs, anexos) fica em .balcao/, ignorado pelo Git.
import { spawn, spawnSync, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import readline from 'node:readline/promises'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const API = path.join(ROOT, 'api')
const WEB = path.join(ROOT, 'web')
const STATE_DIR = path.join(ROOT, '.balcao')
const STATE_FILE = path.join(STATE_DIR, 'state.json')
const LOGS = path.join(STATE_DIR, 'logs')
const UPLOADS = path.join(STATE_DIR, 'uploads')

// Identidade da cópia: nome da pasta + hash do caminho real. Duas worktrees nunca dividem o mesmo id.
const hash = createHash('sha1').update(fs.realpathSync(ROOT)).digest('hex')
const slug = path.basename(ROOT).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20) || 'copia'
const ID = `${slug}-${hash.slice(0, 6)}`
const PROJECT = `balcao-${ID}`
const DB_NAME = `balcao_${ID.replace(/-/g, '_')}`
const OFFSET = (parseInt(hash.slice(0, 8), 16) % 100) + 1 // 1..100: nunca as portas padrão
const BASES = { api: 4000, web: 5173, db: 5432 }
const PROCS = ['api', 'worker', 'web']

const log = (msg) => console.log(`[balcao] ${msg}`)
function fail(msg) {
  console.error(`[balcao] ERRO: ${msg}`)
  process.exit(1)
}

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', ...opts })
  if (r.error) fail(`não foi possível rodar ${cmd}: ${r.error.message}`)
  if (r.status !== 0) fail(`${cmd} ${args.join(' ')} saiu com código ${r.status}`)
}

const readState = () => (fs.existsSync(STATE_FILE) ? JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) : { pids: {} })
const writeState = (s) => fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2) + '\n')

function pidAlive(pid) {
  if (!pid) return false
  try {
    process.kill(pid, 0)
  } catch {
    return false
  }
  // Protege contra PID reaproveitado pelo sistema: o processo precisa ser um `npm run` nosso.
  const r = spawnSync('ps', ['-o', 'command=', '-p', String(pid)], { encoding: 'utf8' })
  return r.status === 0 && r.stdout.includes('npm')
}

function canConnect(port, host) {
  return new Promise((resolve) => {
    const s = net.connect({ port, host })
    const done = (ok) => {
      s.destroy()
      resolve(ok)
    }
    s.setTimeout(300, () => done(false))
    s.once('connect', () => done(true))
    s.once('error', () => done(false))
  })
}

function canListen(port) {
  return new Promise((resolve) => {
    const srv = net.createServer()
    srv.once('error', () => resolve(false))
    srv.listen(port, '127.0.0.1', () => srv.close(() => resolve(true)))
  })
}

async function portFree(port) {
  if (await canConnect(port, '127.0.0.1')) return false
  if (await canConnect(port, '::1')) return false
  return canListen(port)
}

async function pickPort(name, wanted, taken) {
  if (wanted && !taken.has(wanted) && (await portFree(wanted))) return wanted
  for (let p = BASES[name] + OFFSET; p < BASES[name] + OFFSET + 500; p++) {
    if (!taken.has(p) && (await portFree(p))) return p
  }
  fail(`nenhuma porta livre para ${name} a partir de ${BASES[name] + OFFSET}`)
}

function dbRunning() {
  const r = spawnSync('docker', ['compose', '-p', PROJECT, 'ps', '--status', 'running', '-q', 'db'], { cwd: ROOT, encoding: 'utf8' })
  return r.status === 0 && r.stdout.trim() !== ''
}

// Atualiza só as chaves do harness; o resto do arquivo (ex.: OPENAI_API_KEY) fica como está.
function writeEnvFile(file, base, values) {
  const src = fs.existsSync(file) ? file : base
  const lines = src && fs.existsSync(src) ? fs.readFileSync(src, 'utf8').split('\n') : []
  const rest = lines.filter((l) => l.trim() !== '' && !Object.keys(values).includes(l.split('=')[0].trim()))
  const out = [...rest, ...Object.entries(values).map(([k, v]) => `${k}=${v}`)].join('\n') + '\n'
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== out) fs.writeFileSync(file, out)
}

function newer(a, b) {
  return !fs.existsSync(b) || fs.statSync(a).mtimeMs > fs.statSync(b).mtimeMs
}

function install(dir) {
  const marker = path.join(dir, 'node_modules', '.package-lock.json')
  if (!newer(path.join(dir, 'package-lock.json'), marker)) return false
  log(`instalando dependências em ${path.relative(ROOT, dir) || '.'}/ (npm ci)`)
  run('npm', ['ci', '--no-audit', '--no-fund'], { cwd: dir })
  return true
}

function start(name, cwd, args, env) {
  const out = fs.openSync(path.join(LOGS, `${name}.log`), 'a')
  const child = spawn('npm', ['run', ...args], { cwd, env, detached: true, stdio: ['ignore', out, out] })
  child.unref()
  return child.pid
}

async function waitHttp(name, url, logFile) {
  const until = Date.now() + 90_000
  while (Date.now() < until) {
    try {
      const res = await fetch(url)
      if (res.ok) return
    } catch {
      // ainda subindo
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  const tail = fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8').split('\n').slice(-30).join('\n') : ''
  fail(`${name} não respondeu em ${url} depois de 90s. Fim do log (${logFile}):\n${tail}`)
}

async function stopProc(pid) {
  try {
    process.kill(-pid, 'SIGTERM')
  } catch {
    return
  }
  for (let i = 0; i < 20; i++) {
    try {
      process.kill(-pid, 0)
    } catch {
      return
    }
    await new Promise((r) => setTimeout(r, 250))
  }
  try {
    process.kill(-pid, 'SIGKILL')
  } catch {
    // já saiu
  }
}

function installHook() {
  const current = spawnSync('git', ['config', '--get', 'core.hooksPath'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim()
  if (current !== '.githooks') execFileSync('git', ['config', 'core.hooksPath', '.githooks'], { cwd: ROOT })
}

async function up() {
  if (spawnSync('docker', ['info'], { stdio: 'ignore' }).status !== 0) fail('Docker não está rodando. Abra o Docker e rode de novo.')
  fs.mkdirSync(LOGS, { recursive: true })
  fs.mkdirSync(UPLOADS, { recursive: true })
  const state = readState()
  const alive = Object.fromEntries(PROCS.map((p) => [p, pidAlive(state.pids?.[p])]))
  const old = state.ports || {}

  // Porta que a própria cópia já ocupa continua a mesma; as outras são testadas antes de usar.
  const taken = new Set()
  const ports = {}
  ports.db = old.db && dbRunning() ? old.db : await pickPort('db', old.db, taken)
  taken.add(ports.db)
  ports.api = old.api && alive.api ? old.api : await pickPort('api', old.api, taken)
  taken.add(ports.api)
  ports.web = old.web && alive.web ? old.web : await pickPort('web', old.web, taken)
  writeState({ ...state, id: ID, project: PROJECT, ports })

  const apiUrl = `http://localhost:${ports.api}`
  const webUrl = `http://localhost:${ports.web}`
  // O padrão do Prisma é desistir em 5s, pouco para uma máquina ocupada.
  const dbUrl = `postgresql://balcao:balcao@localhost:${ports.db}/${DB_NAME}?connect_timeout=30`
  const apiEnv = { DATABASE_URL: dbUrl, PORT: String(ports.api), UPLOAD_DIR: UPLOADS, WEB_ORIGIN: webUrl }
  writeEnvFile(path.join(API, '.env'), path.join(API, '.env.example'), apiEnv)
  writeEnvFile(path.join(WEB, '.env.local'), null, { VITE_API_URL: apiUrl })
  // O ambiente do terminal não pode vencer o .env da cópia (o --env-file do Node dá prioridade ao ambiente).
  const env = { ...process.env, ...apiEnv, VITE_API_URL: apiUrl }

  installHook()
  install(ROOT)
  const apiInstalled = install(API)
  install(WEB)
  const client = path.join(API, 'node_modules', '.prisma', 'client', 'index.js')
  if (apiInstalled || newer(path.join(API, 'prisma', 'schema.prisma'), client)) {
    log('gerando o cliente do Prisma')
    run('npx', ['prisma', 'generate'], { cwd: API, env })
  }

  log(`subindo o Postgres da cópia (projeto ${PROJECT})`)
  run('docker', ['compose', '-p', PROJECT, 'up', '-d', '--wait', '--wait-timeout', '90'], {
    cwd: ROOT,
    env: { ...process.env, BALCAO_DB_PORT: String(ports.db), BALCAO_DB_NAME: DB_NAME },
  })
  log('aplicando migrations e seed')
  run('npx', ['prisma', 'migrate', 'deploy'], { cwd: API, env })
  run('npm', ['run', 'seed'], { cwd: API, env })

  const pids = { ...state.pids }
  const apiChanged = old.api !== ports.api
  if (!alive.api) pids.api = start('api', API, ['dev'], env)
  if (!alive.worker) pids.worker = start('worker', API, ['worker'], env)
  if (alive.web && apiChanged) await stopProc(state.pids.web)
  if (!alive.web || apiChanged) pids.web = start('web', WEB, ['dev', '--', '--port', String(ports.web), '--strictPort'], env)
  writeState({ id: ID, project: PROJECT, ports, pids })

  await waitHttp('API', `${apiUrl}/api/health`, path.join(LOGS, 'api.log'))
  await waitHttp('Front', webUrl, path.join(LOGS, 'web.log'))
  await new Promise((r) => setTimeout(r, 1000))
  if (!pidAlive(pids.worker)) fail(`o worker caiu. Veja ${path.join(LOGS, 'worker.log')}`)

  console.log(`
Balcão no ar (cópia ${ID})
  API:     ${apiUrl}
  Front:   ${webUrl}
  Banco:   ${dbUrl} (Postgres do projeto Docker ${PROJECT})
  Anexos:  ${UPLOADS}
  Logs:    ${LOGS}
  Derrubar: npm run down`)
}

// Apagar dados nunca é silencioso: mostra o que some e espera a confirmação de uma pessoa.
async function confirmaLimpeza() {
  const anexos = fs.existsSync(UPLOADS) ? fs.readdirSync(UPLOADS).length : 0
  console.log(`Isto apaga de vez os dados da cópia ${ID}:
  Banco:   ${DB_NAME} (chamados, respostas e contas criadas)
  Anexos:  ${anexos} arquivo(s) em ${UPLOADS}
Para só parar e guardar os dados, use npm run down.`)
  if (process.argv.includes('--sim')) return
  if (!process.stdin.isTTY) fail('nada foi apagado. Sem terminal para confirmar: pergunte a quem usa esta cópia e, com o sim, rode npm run down:clean -- --sim')
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  const resposta = await rl.question(`Digite ${ID} para confirmar: `)
  rl.close()
  if (resposta.trim() !== ID) fail('confirmação não bate; nada foi apagado')
}

async function down(clean) {
  if (clean) await confirmaLimpeza()
  const state = readState()
  for (const p of PROCS) {
    const pid = state.pids?.[p]
    if (pidAlive(pid)) {
      log(`parando ${p} (pid ${pid})`)
      await stopProc(pid)
    }
  }
  if (fs.existsSync(STATE_FILE)) writeState({ ...state, pids: {} })
  log(`${clean ? 'removendo' : 'parando'} o Postgres da cópia (projeto ${PROJECT})`)
  run('docker', ['compose', '-p', PROJECT, clean ? 'down' : 'stop', ...(clean ? ['-v'] : [])], { cwd: ROOT })
  if (clean) {
    fs.rmSync(STATE_DIR, { recursive: true, force: true })
    log('banco, anexos e estado da cópia apagados')
  }
  log(`cópia ${ID} derrubada`)
}

const [cmd, flag] = process.argv.slice(2)
if (cmd === 'up') await up()
else if (cmd === 'down') await down(flag === '--clean')
else fail('uso: node scripts/ambiente.mjs up | down [--clean [--sim]]')
