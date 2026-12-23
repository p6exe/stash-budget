#!/usr/bin/env node
// Verification harness for Stash. Run from the repo root:
//   npm run verify -- <command> [options]
// Commands: launch, doctor, run, cleanup. See ../SKILL.md.

import { spawn, execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const ROOT = process.cwd()
const VERIFY_DIR = path.join(ROOT, '.verify')
const INSTANCE_FILE = path.join(VERIFY_DIR, 'instance.json')
const EVIDENCE_DIR = path.join(VERIFY_DIR, 'evidence')
const BASE_PATH = '/stash-budget/'
const DEFAULT_PORTS = { preview: 4199, dev: 5199 }

function parseArgs(argv) {
  const args = { _: [] }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a.startsWith('--')) {
      const key = a.slice(2)
      const next = argv[i + 1]
      if (next === undefined || next.startsWith('--')) args[key] = true
      else args[key] = argv[++i]
    } else args._.push(a)
  }
  return args
}

function readInstance() {
  if (!fs.existsSync(INSTANCE_FILE)) return null
  return JSON.parse(fs.readFileSync(INSTANCE_FILE, 'utf8'))
}

function pidAlive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

// The build fingerprint: commit plus a hash of uncommitted changes, so doctor can tell
// when the code changed after a preview build even if the tree was already dirty.
function gitState() {
  try {
    const git = (cmd) => execSync(cmd, { cwd: ROOT, maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] }).toString()
    const commit = git('git rev-parse --short HEAD').trim()
    const status = git('git status --porcelain -- . ":!.verify"')
    const dirty = status.trim() !== ''
    const changes = dirty ? createHash('sha1').update(status + git('git diff HEAD')).digest('hex').slice(0, 8) : ''
    return { commit, dirty, changes }
  } catch {
    return { commit: 'unknown', dirty: true, changes: 'unknown' }
  }
}

async function fetchText(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(3000) })
  return { status: res.status, text: await res.text() }
}

async function checkApp(url) {
  const problems = []
  try {
    const page = await fetchText(url)
    if (page.status !== 200) problems.push(`GET ${url} returned ${page.status}`)
    if (!page.text.includes('<title>Stash</title>')) problems.push(`${url} is not Stash (no <title>Stash</title>)`)
  } catch (e) {
    problems.push(`GET ${url} failed: ${e.message}`)
  }
  return problems
}

function killTree(pid) {
  if (process.platform === 'win32') {
    try {
      execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' })
    } catch {
      // already gone
    }
  } else {
    try {
      process.kill(-pid, 'SIGTERM')
    } catch {
      // already gone
    }
  }
}

async function launch(args) {
  const mode = args.mode === 'dev' ? 'dev' : 'preview'
  const port = Number(args.port ?? DEFAULT_PORTS[mode])
  const existing = readInstance()
  if (existing && pidAlive(existing.pid)) {
    console.error(`An instance this harness started is already running (pid ${existing.pid}, ${existing.url}). Run cleanup first.`)
    process.exit(1)
  }
  const url = `http://localhost:${port}${BASE_PATH}`
  if ((await checkApp(url)).length === 0) {
    console.error(`Port ${port} already serves something this harness did not start. Pick another --port; never drive it.`)
    process.exit(1)
  }

  fs.mkdirSync(VERIFY_DIR, { recursive: true })
  const git = gitState()
  if (mode === 'preview') {
    console.log('Building production bundle (npm run build)...')
    execSync('npm run build', { cwd: ROOT, stdio: 'inherit' })
  }
  const logFile = path.join(VERIFY_DIR, `server-${mode}-${port}.log`)
  const out = fs.openSync(logFile, 'w')
  const viteArgs = mode === 'dev' ? ['vite'] : ['vite', 'preview']
  const child = spawn(`npx ${viteArgs.join(' ')} --port ${port} --strictPort --host localhost`, {
    cwd: ROOT,
    detached: true,
    shell: true,
    stdio: ['ignore', out, out],
    windowsHide: true,
  })
  child.unref()

  const deadline = Date.now() + 60_000
  let problems = ['not checked yet']
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 500))
    problems = await checkApp(url)
    if (problems.length === 0) break
  }
  if (problems.length) {
    killTree(child.pid)
    console.error(`Server never became ready:\n- ${problems.join('\n- ')}\nLog: ${logFile}`)
    process.exit(1)
  }
  const instance = { pid: child.pid, mode, port, url, log: logFile, commit: git.commit, dirty: git.dirty, changes: git.changes, startedAt: new Date().toISOString() }
  fs.writeFileSync(INSTANCE_FILE, JSON.stringify(instance, null, 2))
  console.log(`READY ${url} (mode=${mode}, pid=${child.pid}, commit=${git.commit}${git.dirty ? '+dirty' : ''})`)
}

async function doctor() {
  const instance = readInstance()
  if (!instance) {
    console.error('UNHEALTHY: no instance started by this harness (.verify/instance.json missing). Run launch.')
    process.exit(1)
  }
  const problems = []
  if (!pidAlive(instance.pid)) problems.push(`server process ${instance.pid} is not running`)
  problems.push(...(await checkApp(instance.url)))
  if (instance.mode === 'preview') {
    try {
      const m = await fetchText(new URL('manifest.webmanifest', instance.url).href)
      if (m.status !== 200) problems.push(`manifest.webmanifest returned ${m.status}`)
    } catch (e) {
      problems.push(`manifest fetch failed: ${e.message}`)
    }
  }
  const git = gitState()
  const stale = instance.commit !== git.commit || instance.changes !== git.changes
  const report = { ...instance, currentCommit: git.commit, currentChanges: git.changes, stale }
  console.log(JSON.stringify(report, null, 2))
  if (stale && instance.mode === 'preview') {
    console.log('WARNING: code changed since this preview build. Run cleanup and launch again to verify the current code.')
  }
  if (problems.length) {
    console.error(`UNHEALTHY:\n- ${problems.join('\n- ')}`)
    process.exit(1)
  }
  console.log('HEALTHY')
}

function stamp() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}

async function run(args) {
  const journeyPath = args._[1]
  if (!journeyPath) {
    console.error('Usage: npm run verify -- run <journey.mjs> [--browser webkit|chromium] [--device "iPhone 15"] [--color-scheme light|dark]')
    process.exit(1)
  }
  const instance = readInstance()
  if (!instance || !pidAlive(instance.pid)) {
    console.error('No healthy instance. Run launch, then doctor.')
    process.exit(1)
  }
  const pw = await import('playwright')
  const journeyUrl = pathToFileURL(path.resolve(ROOT, journeyPath)).href
  const journey = await import(journeyUrl)
  const meta = journey.meta ?? {}
  const browserName = args.browser ?? meta.browser ?? 'webkit'
  const deviceName = args.device ?? meta.device ?? 'iPhone 15'
  const colorScheme = args['color-scheme'] ?? meta.colorScheme ?? 'light'
  if (meta.mode && meta.mode !== instance.mode) {
    console.error(`This journey needs a ${meta.mode} instance; the running one is ${instance.mode}.`)
    process.exit(1)
  }

  const name = path.basename(journeyPath, path.extname(journeyPath))
  const dir = path.join(EVIDENCE_DIR, `${stamp()}-${name}-${browserName}-${colorScheme}`)
  fs.mkdirSync(dir, { recursive: true })
  const stepsLog = path.join(dir, 'steps.log')
  const consoleLog = path.join(dir, 'console.log')
  const log = (msg) => {
    fs.appendFileSync(stepsLog, `${new Date().toISOString()} ${msg}\n`)
    console.log(`  ${msg}`)
  }
  const pageErrors = []

  const browser = await pw[browserName].launch()
  const device = pw.devices[deviceName]
  if (!device) throw new Error(`Unknown Playwright device "${deviceName}"`)
  const { defaultBrowserType: _ignored, ...deviceOptions } = device
  const context = await browser.newContext({ ...deviceOptions, colorScheme })
  // Stash is used from the Home Screen, so by default the page is the installed app, as Safari tells it
  // (navigator.standalone). A journey about the Safari tab says meta.installed = false.
  if (meta.installed !== false) await context.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true, configurable: true }))
  await context.tracing.start({ screenshots: true, snapshots: true })
  const page = await context.newPage()
  page.on('console', (m) => fs.appendFileSync(consoleLog, `[${m.type()}] ${m.text()}\n`))
  page.on('pageerror', (e) => {
    pageErrors.push(e.message)
    fs.appendFileSync(consoleLog, `[pageerror] ${e.message}\n`)
  })

  let shotN = 0
  /** `p` is another page than the journey's own. */
  const shot = async (label, p = page) => {
    const file = path.join(dir, `${String(++shotN).padStart(2, '0')}-${label}.png`)
    // Capture where a sheet, a tab or a tile ends up, not a frame of it on its way.
    const moving = ['rise', 'leave', 'fade', 'settle']
    await p.evaluate((names) => Promise.allSettled(document.getAnimations().filter((a) => names.some((name) => a.animationName?.includes(name))).map((a) => a.finished)), moving).catch(() => undefined)
    // A sheet is a fixed full-screen dialog that scrolls by itself: a full-page capture would
    // stitch the page behind it under the sheet, so capture what the phone shows instead.
    const sheetOpen = await p.evaluate(() => !!document.querySelector('dialog[open]')).catch(() => false)
    await p.screenshot({ path: file, fullPage: !sheetOpen })
    log(`screenshot ${path.basename(file)}`)
  }
  const aria = async (label) => {
    const file = path.join(dir, `${label}.aria.txt`)
    fs.writeFileSync(file, await page.locator('body').ariaSnapshot())
    log(`aria snapshot ${path.basename(file)}`)
  }
  const check = (cond, msg) => {
    if (!cond) throw new Error(`Check failed: ${msg}`)
    log(`ok: ${msg}`)
  }

  // The app shows a write once its database says so, so anything after a write is waited for, not
  // read once. A read that throws counts as "not yet", and its error is named if time runs out.
  const until = async (read, msg, timeout = 5000) => {
    const deadline = Date.now() + timeout
    for (;;) {
      let last
      try {
        last = await read()
        if (last) break
      } catch (e) {
        last = e.message
      }
      if (Date.now() > deadline) throw new Error(`Still not true after ${timeout}ms: ${msg} (last read: ${last})`)
      await new Promise((r) => setTimeout(r, 50))
    }
    log(`ok: ${msg}`)
  }

  // Builds the app again over the running preview, as a deploy to GitHub Pages would: into a folder of
  // its own, then swapped in whole. `version` names the build; leave it out to rebuild this commit as
  // launch did. Preview serves from disk on every request, so the next fetch gets the new build.
  const redeploy = (version) => {
    if (instance.mode !== 'preview') throw new Error('redeploy needs a preview instance')
    const next = path.join(VERIFY_DIR, 'redeploy-dist')
    const dist = path.join(ROOT, 'dist')
    fs.rmSync(next, { recursive: true, force: true })
    const env = { ...process.env }
    if (version) env.STASH_VERSION = version
    else delete env.STASH_VERSION
    execSync(`npx vite build --outDir "${next}" --emptyOutDir`, { cwd: ROOT, env, stdio: ['ignore', 'ignore', 'inherit'] })
    fs.rmSync(dist, { recursive: true, force: true })
    fs.renameSync(next, dist)
    log(`redeployed ${version ?? 'this commit'} over the preview`)
  }

  console.log(`Running ${name} on ${browserName} as "${deviceName}" (${colorScheme}) against ${instance.url}`)
  const result = { journey: journeyPath, browser: browserName, device: deviceName, colorScheme, url: instance.url, mode: instance.mode, commit: instance.commit, dirty: instance.dirty, passed: false, error: null, pageErrors }
  try {
    await journey.default({ page, context, browser, url: instance.url, shot, aria, log, check, until, redeploy })
    if (pageErrors.length) throw new Error(`Uncaught page errors: ${pageErrors.join(' | ')}`)
    result.passed = true
  } catch (e) {
    result.error = e.message
    try {
      await shot('failure')
    } catch {
      // page may be gone
    }
  } finally {
    await context.tracing.stop({ path: path.join(dir, 'trace.zip') })
  }
  fs.writeFileSync(path.join(dir, 'result.json'), JSON.stringify(result, null, 2))
  console.log(`${result.passed ? 'PASS' : 'FAIL'} ${name}${result.error ? `: ${result.error}` : ''}`)
  console.log(`Evidence: ${path.relative(ROOT, dir)}`)
  // Windows can leave one of WebKit's helper processes half ended, and close() then waits for it for
  // good. The verdict is in by now, so that only costs a note.
  const closed = await Promise.race([browser.close().then(() => true), new Promise((r) => setTimeout(() => r(false), 10_000))])
  if (!closed) console.log(`NOTE ${browserName} did not finish closing after the journey ended.`)
  process.exit(result.passed ? 0 : 1)
}

function cleanup() {
  const instance = readInstance()
  if (instance) {
    killTree(instance.pid)
    fs.rmSync(INSTANCE_FILE, { force: true })
    fs.rmSync(instance.log, { force: true })
    console.log(`Stopped pid ${instance.pid} (${instance.url}).`)
  } else {
    console.log('No instance to stop.')
  }
  console.log(`Evidence kept in ${path.relative(ROOT, EVIDENCE_DIR)}`)
}

const args = parseArgs(process.argv.slice(2))
const commands = { launch, doctor, run, cleanup }
const cmd = commands[args._[0]]
if (!cmd) {
  console.error('Usage: npm run verify -- <launch|doctor|run|cleanup> [options]')
  process.exit(1)
}
await cmd(args)
