import { execFile } from 'child_process'
import path from 'path'
import { promisify } from 'util'

const execFileAsync = promisify(execFile)
const NCM_ENTRY = path.join(process.cwd(), 'node_modules', '@music163', 'ncm-cli', 'dist', 'index.js')
const EXTRA_PATHS = [
  'C:\\Program Files\\MPV Player',
]

function commandEnv() {
  return {
    ...process.env,
    PATH: [...EXTRA_PATHS, process.env.PATH ?? ''].join(path.delimiter),
  }
}

type NcmCommand = string[]

export interface NcmCliStatus {
  installed: boolean
  configured: boolean
  mpvInstalled: boolean
  playable: boolean
  message: string
}

export interface NcmCliResult {
  ok: boolean
  command: string
  output?: string
  error?: string
}

function cleanOutput(value?: string) {
  return (value ?? '').trim()
}

async function run(args: NcmCommand, timeout = 20000): Promise<NcmCliResult> {
  try {
    const { stdout, stderr } = await execFileAsync(process.execPath, [NCM_ENTRY, ...args], {
      cwd: process.cwd(),
      env: commandEnv(),
      timeout,
      windowsHide: true,
      maxBuffer: 1024 * 1024,
    })

    return {
      ok: true,
      command: `ncm-cli ${args.join(' ')}`,
      output: cleanOutput(stdout || stderr),
    }
  } catch (error) {
    const err = error as { stdout?: string; stderr?: string; message?: string; code?: string | number }
    return {
      ok: false,
      command: `ncm-cli ${args.join(' ')}`,
      output: cleanOutput(err.stdout),
      error: cleanOutput(err.stderr || err.message),
    }
  }
}

async function commandExists(command: string) {
  const checker = process.platform === 'win32' ? 'where.exe' : 'which'
  try {
    await execFileAsync(checker, [command], { env: commandEnv(), timeout: 5000, windowsHide: true })
    return true
  } catch {
    return false
  }
}

export async function getNcmCliStatus(): Promise<NcmCliStatus> {
  const [version, config, mpvInstalled] = await Promise.all([
    run(['--version'], 8000),
    run(['config', 'list'], 8000),
    commandExists('mpv'),
  ])

  const installed = version.ok
  const combinedConfig = `${config.output ?? ''} ${config.error ?? ''}`
  const configured = config.ok && Boolean(combinedConfig.trim()) && /appId|privateKey/i.test(combinedConfig)
  const playable = installed && configured && mpvInstalled

  let message = 'ncm-cli is ready.'
  if (!installed) message = 'ncm-cli is not installed.'
  else if (!configured) message = 'ncm-cli needs App ID and Private Key configuration.'
  else if (!mpvInstalled) message = 'mpv is missing, so local playback will not produce sound.'

  return { installed, configured, mpvInstalled, playable, message }
}

export async function ncmPlaySong(input: { encryptedId?: string; originalId?: string; id?: string }) {
  const encryptedId = input.encryptedId || input.id
  const originalId = input.originalId || input.id
  if (!encryptedId || !originalId) {
    return { ok: false, command: 'ncm-cli play', error: 'Missing encryptedId/originalId for ncm-cli playback.' } satisfies NcmCliResult
  }

  return run(['play', '--song', '--encrypted-id', encryptedId, '--original-id', originalId], 30000)
}

export async function ncmControl(action: string, value?: number) {
  switch (action) {
    case 'pause':
    case 'resume':
    case 'next':
    case 'prev':
    case 'state':
      return run([action], 15000)
    case 'volume':
      return run(['volume', String(Math.max(0, Math.min(100, Math.round(value ?? 70))))], 15000)
    default:
      return { ok: false, command: `ncm-cli ${action}`, error: `Unsupported ncm-cli action: ${action}` } satisfies NcmCliResult
  }
}
