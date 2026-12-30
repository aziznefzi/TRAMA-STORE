/**
 * Stateless, Deterministic Device ID Generator for TRAMA.
 *
 * SECURITY & PRIVACY INVARIANT:
 *   - NEVER reads from or writes to `localStorage`, `sessionStorage`, `IndexedDB`, or `document.cookie`.
 *   - Recomputes the exact same 64-character SHA-256 hex Device ID on demand from stable
 *     hardware, OS, display, WebGL GPU, and deterministic Canvas characteristics.
 *   - Sent via `X-Device-Id` header on protected requests; the backend immediately converts it
 *     into an irreversible server-peppered HMAC-SHA256 hash and never stores the raw value.
 */

function getWebGLSignature() {
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl')
    if (!gl) return 'webgl:unavailable'

    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info')
    const vendor = debugInfo
      ? gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL)
      : gl.getParameter(gl.VENDOR)
    const renderer = debugInfo
      ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)
      : gl.getParameter(gl.RENDERER)

    return `${String(vendor || 'v')}|${String(renderer || 'r')}`
  } catch {
    return 'webgl:error'
  }
}

function renderDeterministicCanvasOnce() {
  const canvas = document.createElement('canvas')
  canvas.width = 240
  canvas.height = 48
  const ctx = canvas.getContext('2d')
  if (!ctx) return 'canvas:unavailable'

  ctx.textBaseline = 'top'
  ctx.font = '14px Georgia, serif'
  ctx.fillStyle = '#141414'
  ctx.fillRect(8, 6, 92, 18)
  ctx.fillStyle = '#8c5a3c'
  ctx.fillText('TRAMA-ATELIER-01', 12, 10)
  ctx.strokeStyle = '#6b6863'
  ctx.beginPath()
  ctx.arc(196, 24, 14, 0, Math.PI * 1.5)
  ctx.stroke()

  return canvas.toDataURL('image/png')
}

function getCanvasSignature() {
  try {
    // Self-check determinism: browsers with anti-fingerprinting noise (Brave Shields / Firefox RFP)
    // return different pixels on consecutive reads — detect that and return a stable marker so
    // legitimate privacy-focused humans are NEVER falsely flagged for Device-ID rotation!
    const first = renderDeterministicCanvasOnce()
    const second = renderDeterministicCanvasOnce()
    return first === second ? first : 'canvas:randomized'
  } catch {
    return 'canvas:error'
  }
}

function getHardwareSignals() {
  const nav = typeof navigator !== 'undefined' ? navigator : {}
  const scr = typeof window !== 'undefined' && window.screen ? window.screen : {}

  let timeZone = 'UTC'
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    timeZone = 'UTC'
  }

  let audioRate = '0'
  try {
    const AudioCtx = window.OfflineAudioContext || window.AudioContext || window.webkitAudioContext
    if (AudioCtx) {
      const offline = new window.OfflineAudioContext(1, 1, 44100)
      audioRate = String(offline.sampleRate || 44100)
    }
  } catch {
    audioRate = '0'
  }

  const platform =
    nav.userAgentData?.platform || nav.platform || 'unknown-platform'
  const cores = String(nav.hardwareConcurrency || 0)
  const memory = String(nav.deviceMemory || 0)
  const touchPoints = String(nav.maxTouchPoints || 0)
  const language = String(nav.language || 'en')
  // Intentionally omit screen.width/height and window.devicePixelRatio so browser zoom (Ctrl+/-)
  // or dragging the window to an external monitor NEVER mutates the Admin's Device ID mid-session!
  const colorDepth = String(scr.colorDepth || 24)

  return [
    'trama-fp-v2',
    platform,
    cores,
    memory,
    touchPoints,
    language,
    timeZone,
    colorDepth,
    audioRate,
    getWebGLSignature(),
    getCanvasSignature(),
  ].join('||')
}

async function sha256Hex(input) {
  const encoded = new TextEncoder().encode(input)

  if (typeof crypto !== 'undefined' && crypto.subtle?.digest) {
    const hashBuffer = await crypto.subtle.digest('SHA-256', encoded)
    return Array.from(new Uint8Array(hashBuffer))
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('')
  }

  // Deterministic fallback hash only if WebCrypto subtle is unavailable (e.g. non-secure HTTP host)
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  const part1 = ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0'))
  return (part1 + part1 + part1 + part1).slice(0, 64)
}

/**
 * Generates TRAMA's deterministic 64-character hex Device ID on the fly.
 * Call this fresh whenever sending a request to the backend — never store the result in browser storage.
 */
export async function generateDeviceId() {
  const rawSignals = getHardwareSignals()
  return sha256Hex(rawSignals)
}
