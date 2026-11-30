// One PNG of a page, or of one element on it, taken with the installed Chrome
// over its DevTools pipe. Needs Node 20+ and Chrome; there is nothing to
// install. The approach follows stageshow's `film.mjs --still` (Benji Taylor,
// MIT): the installed browser, a fixed viewport, one selected element at 2x.

import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { parseArgs } from 'node:util'

const USAGE = `Usage: node screenshot.mjs <url> --out <file.png> [options]

  --out <file>     where to write the PNG (required)
  --select <css>   capture only the first element matching this selector
  --width <px>     viewport width (default 1280)
  --height <px>    viewport height (default 800)
  --dark           emulate prefers-color-scheme: dark (light otherwise)
  --eval <js>      run this in the page before capturing, to reach a state
                   (open a menu, switch a tab); a returned promise is awaited
  --wait <ms>      pause for the page to settle before capturing (default 500)

Captures at 2x. Chrome is found in its usual place; CHROME_PATH names another.`

const CHROME_PATHS = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/snap/bin/chromium',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
]
const DEADLINE_MS = 120_000
const POLL_LIMIT_MS = 30_000

function quit(message, code) {
  console.error(message)
  process.exit(code)
}

let args
try {
  args = parseArgs({
    allowPositionals: true,
    options: {
      out: { type: 'string' },
      select: { type: 'string' },
      width: { type: 'string', default: '1280' },
      height: { type: 'string', default: '800' },
      dark: { type: 'boolean', default: false },
      eval: { type: 'string' },
      wait: { type: 'string', default: '500' },
      help: { type: 'boolean', default: false },
    },
  })
} catch (error) {
  quit(`screenshot: ${error.message}\n\n${USAGE}`, 2)
}
const options = args.values
const [url] = args.positionals
if (options.help) {
  console.log(USAGE)
  process.exit(0)
}
if (!url || !options.out) quit(USAGE, 2)

const chromePath = process.env.CHROME_PATH ?? CHROME_PATHS.find((path) => existsSync(path))
if (!chromePath || !existsSync(chromePath)) {
  quit('screenshot: Chrome not found. Install Google Chrome, or set CHROME_PATH to a Chrome or Chromium binary.', 2)
}

const profile = mkdtempSync(join(tmpdir(), 'pr-screenshot-'))
const chrome = spawn(
  chromePath,
  ['--headless', '--remote-debugging-pipe', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars'],
  { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] },
)
const [, , , toChrome, fromChrome] = chrome.stdio
const closed = new Promise((done) => chrome.once('exit', done).once('error', done))

// The DevTools protocol over the pipe: JSON messages, each ended by a NUL.
const pending = new Map()
let lastId = 0
let sessionId
let buffered = ''

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    pending.set(++lastId, { resolve, reject })
    toChrome.write(`${JSON.stringify({ id: lastId, method, params, sessionId })}\0`)
  })
}

toChrome.on('error', () => {})
fromChrome.setEncoding('utf8').on('data', (chunk) => {
  buffered += chunk
  if (!chunk.includes('\0')) return
  const messages = buffered.split('\0')
  buffered = messages.pop()
  for (const text of messages) {
    const message = JSON.parse(text)
    const reply = pending.get(message.id)
    if (!reply) continue
    pending.delete(message.id)
    if (message.error) reply.reject(new Error(message.error.message))
    else reply.resolve(message.result)
  }
})
closed.then(() => {
  for (const { reject } of pending.values()) reject(new Error('Chrome exited before the capture finished'))
})

async function evaluate(expression) {
  const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  if (exceptionDetails) throw new Error((exceptionDetails.exception?.description ?? exceptionDetails.text).split('\n')[0])
  return result.value
}

async function until(what, check) {
  for (let waited = 0; waited < POLL_LIMIT_MS; waited += 100) {
    const value = await check()
    if (value) return value
    await sleep(100)
  }
  throw new Error(`gave up waiting for ${what}`)
}

// The element's box in page coordinates, or null while it has no size.
const boxOf = (selector) =>
  evaluate(`(() => {
    const box = document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect()
    if (!box?.width || !box.height) return null
    return { x: Math.floor(box.x + scrollX), y: Math.floor(box.y + scrollY), width: Math.ceil(box.width), height: Math.ceil(box.height) }
  })()`)

async function capture() {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
  ;({ sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }))
  await send('Emulation.setDeviceMetricsOverride', {
    width: Number(options.width),
    height: Number(options.height),
    deviceScaleFactor: 2,
    mobile: false,
  })
  // Set either way: left alone, headless Chrome follows the machine's own theme.
  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-color-scheme', value: options.dark ? 'dark' : 'light' }],
  })

  const { errorText } = await send('Page.navigate', { url })
  if (errorText) throw new Error(`could not open ${url} (${errorText})`)
  // Evaluating mid-navigation fails while the old document is torn down: not loaded yet.
  await until('the page to load', () =>
    evaluate(`location.href !== 'about:blank' && document.readyState === 'complete'`).catch(() => false),
  )

  const settle = () => sleep(Number(options.wait))
  if (options.eval) {
    await settle()
    await evaluate(options.eval)
  }
  const findBox = options.select && (() => until(`a visible element matching ${options.select}`, () => boxOf(options.select)))
  if (findBox) await findBox()
  await evaluate('document.fonts.ready.then(() => true)')
  await settle()

  // Measured again after settling, once fonts and entrances have stopped moving it.
  const clip = findBox && { ...(await findBox()), scale: 1 }
  const { data } = await send('Page.captureScreenshot', { format: 'png', clip, captureBeyondViewport: Boolean(clip) })
  return Buffer.from(data, 'base64')
}

const deadline = sleep(DEADLINE_MS, null, { ref: false }).then(() => {
  throw new Error(`timed out after ${DEADLINE_MS / 1000}s`)
})

try {
  const png = await Promise.race([capture(), deadline])
  const out = resolve(options.out)
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, png)
  // A PNG's width and height sit at bytes 16 and 20 of its header.
  console.log(`${out} (${png.readUInt32BE(16)}x${png.readUInt32BE(20)})`)
} catch (error) {
  console.error(`screenshot: ${error.message}`)
  process.exitCode = 1
} finally {
  chrome.kill()
  await closed
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 })
}
