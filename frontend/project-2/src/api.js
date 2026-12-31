// Shared Backend API Bridge for Project 2 (LOAMY) -> connects to the SAME TRAMA Express + PostgreSQL backend.
// Enforces the exact same stateless X-Device-Id (SHA-256, zero browser storage), CSRF custom header, and dwell telemetry.

const DEFAULT_API =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ? 'http://localhost:4000/api/v1'
    : '/api/v1'

const API_BASE = (import.meta.env?.VITE_API_BASE_URL || DEFAULT_API).replace(/\/+$/, '')

let cachedDeviceId = null

function getCanvasSignature() {
  try {
    const render = () => {
      const canvas = document.createElement('canvas')
      canvas.width = 220
      canvas.height = 40
      const ctx = canvas.getContext('2d')
      if (!ctx) return 'no-canvas'
      ctx.textBaseline = 'top'
      ctx.font = '14px sans-serif'
      ctx.fillStyle = '#ece8e6'
      ctx.fillRect(0, 0, 220, 40)
      ctx.fillStyle = '#12161c'
      ctx.fillText('LOAMY-TRAMA-fp-v2', 6, 12)
      return canvas.toDataURL()
    }
    const first = render()
    const second = render()
    return first === second ? first.slice(0, 128) : 'canvas-randomized'
  } catch {
    return 'canvas-blocked'
  }
}

async function sha256Hex(input) {
  const bytes = new TextEncoder().encode(input)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export async function generateDeviceId() {
  if (cachedDeviceId) return cachedDeviceId
  const signals = [
    'trama-fp-v2',
    navigator.userAgent || '',
    navigator.language || '',
    Array.isArray(navigator.languages) ? navigator.languages.join(',') : '',
    navigator.platform || '',
    String(navigator.hardwareConcurrency || ''),
    String(navigator.maxTouchPoints ?? ''),
    Intl.DateTimeFormat().resolvedOptions().timeZone || '',
    getCanvasSignature(),
  ].join('||')
  cachedDeviceId = await sha256Hex(signals)
  return cachedDeviceId
}

async function apiRequest(path, { method = 'GET', body, dwellMs } = {}) {
  const deviceId = await generateDeviceId()
  const headers = {
    'X-Device-Id': deviceId,
    'X-Requested-With': 'TRAMA-Studio',
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }
  if (typeof dwellMs === 'number' && Number.isFinite(dwellMs)) {
    headers['X-Client-Dwell-Ms'] = String(Math.max(0, Math.round(dwellMs)))
  }

  let response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      credentials: 'include',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    const err = new Error('Backend server is currently unreachable.')
    err.code = 'NETWORK_OFFLINE'
    throw err
  }

  const payload = await response.json().catch(() => null)
  if (!response.ok || !payload?.ok) {
    const firstDetail = Array.isArray(payload?.error?.details)
      ? payload.error.details[0]?.message
      : null
    const err = new Error(firstDetail || payload?.error?.message || 'Request failed.')
    err.code = payload?.error?.code || 'REQUEST_FAILED'
    err.status = response.status
    throw err
  }
  return payload.data
}

export const loamyApi = Object.freeze({
  listProducts: () => apiRequest('/products'),
  validateCoupon: (code, website = '') =>
    apiRequest('/coupons/validate', { method: 'POST', body: { code, website } }),
  placeOrder: (body, dwellMs) => apiRequest('/orders', { method: 'POST', body, dwellMs }),
})
