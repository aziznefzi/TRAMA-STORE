import { generateDeviceId } from '../utils/deviceId'

const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000/api/v1').replace(
  /\/+$/,
  '',
)

async function request(path, { method = 'GET', body, dwellMs } = {}) {
  // Always compute Device ID fresh on demand — NEVER read from localStorage/sessionStorage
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
    const err = new Error('Unable to reach TRAMA security server. Ensure backend is running.')
    err.code = 'NETWORK_OFFLINE'
    err.status = 0
    throw err
  }

  const payload = await response.json().catch(() => null)
  if (!response.ok || !payload?.ok) {
    const err = new Error(payload?.error?.message || 'Request denied by security policy.')
    err.code = payload?.error?.code || 'REQUEST_FAILED'
    err.status = response.status
    err.details = payload?.error?.details || null
    err.retryAfter = Number(response.headers.get('Retry-After')) || err.details?.retryAfterSeconds || null
    throw err
  }

  return payload.data
}

export const authApi = Object.freeze({
  fetchCaptcha: () => request('/auth/captcha'),

  loginStep1: ({ email, password, captchaToken, captchaAnswer, turnstileToken, website, dwellMs }) =>
    request('/auth/login', {
      method: 'POST',
      dwellMs,
      body: {
        email,
        password,
        captchaToken: captchaToken || '',
        captchaAnswer: captchaAnswer || '',
        turnstileToken: turnstileToken || '',
        website: website || '',
      },
    }),

  verifyOtpStep2: ({ challengeToken, otp, website, dwellMs }) =>
    request('/auth/verify-otp', {
      method: 'POST',
      dwellMs,
      body: {
        challengeToken,
        otp,
        website: website || '',
      },
    }),

  resendOtp: ({ challengeToken }) =>
    request('/auth/resend-otp', {
      method: 'POST',
      body: { challengeToken },
    }),

  fetchSession: () => request('/auth/me'),

  refreshSession: () =>
    request('/auth/refresh', {
      method: 'POST',
    }),

  logout: () =>
    request('/auth/logout', {
      method: 'POST',
    }),

  logoutAll: () =>
    request('/auth/logout-all', {
      method: 'POST',
    }),
})
