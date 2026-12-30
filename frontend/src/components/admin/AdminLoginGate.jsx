import { useCallback, useEffect, useRef, useState } from 'react'
import { useStore } from '../../context/StoreContext'
import { useThemeMode } from '../../context/ThemeContext'
import { UI_CLASSES } from '../../data/catalog'
import { authApi } from '../../services/authApi'
import AppIcon from '../common/AppIcon'
import BrandLogo from '../common/BrandLogo'
import ThemeToggle from '../common/ThemeToggle'

function formatCountdown(totalSeconds) {
  if (!totalSeconds || totalSeconds <= 0) return '00:00'
  const mins = Math.floor(totalSeconds / 60)
  const secs = totalSeconds % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export default function AdminLoginGate({ onAuthenticated }) {
  const { switchView } = useStore()
  const { dark } = useThemeMode()

  const [step, setStep] = useState('credentials') // 'credentials' | 'otp'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [websiteHoneypot, setWebsiteHoneypot] = useState('')

  // Layer 1 Captcha state (supports self_hosted SVG and/or Cloudflare Turnstile)
  const [captchaData, setCaptchaData] = useState(null)
  const [captchaLoading, setCaptchaLoading] = useState(true)
  const [captchaAnswer, setCaptchaAnswer] = useState('')
  const [turnstileToken, setTurnstileToken] = useState('')
  const [turnstileStatus, setTurnstileStatus] = useState('idle') // 'idle' | 'loading' | 'ready' | 'error'
  const turnstileContainerRef = useRef(null)
  const turnstileWidgetIdRef = useRef(null)

  // Step 2 Email OTP state
  const [challengeToken, setChallengeToken] = useState('')
  const [maskedEmail, setMaskedEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [demoOtpPreview, setDemoOtpPreview] = useState('')
  const [resendCooldown, setResendCooldown] = useState(0)

  // Security feedback & progressive ban countdown state
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [statusMessage, setStatusMessage] = useState('')
  const [banState, setBanState] = useState(null) // { isPermanent, scope, strikeCount, remainingSec }
  const formLoadedAtRef = useRef(Date.now())

  const loadCaptcha = useCallback(async ({ clearError = true } = {}) => {
    setCaptchaLoading(true)
    setCaptchaAnswer('')
    setTurnstileToken('')
    try {
      const data = await authApi.fetchCaptcha()
      setCaptchaData(data)
      if (clearError) {
        setErrorMessage('')
      }
      if (turnstileWidgetIdRef.current && window.turnstile) {
        setTurnstileStatus('loading')
        window.turnstile.reset(turnstileWidgetIdRef.current)
      }
    } catch (err) {
      if (err.code === 'PERMANENT_BAN' || err.code === 'TEMPORARY_BAN') {
        setBanState({
          isPermanent: Boolean(err.details?.isPermanent),
          scope: err.details?.scope || 'ACCOUNT',
          strikeCount: err.details?.strikeCount || 1,
          remainingSec: err.retryAfter || 0,
        })
      }
      setErrorMessage(err.message)
    } finally {
      setCaptchaLoading(false)
    }
  }, [])

  useEffect(() => {
    formLoadedAtRef.current = Date.now()
    loadCaptcha()
  }, [loadCaptcha])

  // Load Cloudflare Turnstile widget explicitly (React 19 StrictMode-safe with cleanup)
  useEffect(() => {
    const siteKey = captchaData?.turnstileSiteKey
    if (!siteKey || step !== 'credentials') return undefined

    let cancelled = false
    setTurnstileStatus('loading')
    setTurnstileToken('')

    const mountWidget = () => {
      if (cancelled || !window.turnstile || !turnstileContainerRef.current) return
      if (turnstileWidgetIdRef.current) {
        try {
          window.turnstile.remove(turnstileWidgetIdRef.current)
        } catch {
          // Ignore already removed widget
        }
        turnstileWidgetIdRef.current = null
      }
      turnstileContainerRef.current.innerHTML = ''
      turnstileWidgetIdRef.current = window.turnstile.render(turnstileContainerRef.current, {
        sitekey: siteKey,
        action: 'admin_login',
        theme: dark ? 'dark' : 'light',
        callback: (token) => {
          if (!cancelled) {
            setTurnstileToken(token)
            setTurnstileStatus('ready')
          }
        },
        'expired-callback': () => {
          if (!cancelled) {
            setTurnstileToken('')
            setTurnstileStatus('loading')
          }
        },
        'error-callback': () => {
          if (!cancelled) {
            setTurnstileToken('')
            setTurnstileStatus('error')
          }
        },
      })
    }

    if (window.turnstile) {
      mountWidget()
    } else {
      let script = document.querySelector('script[data-trama-turnstile="true"]')
      if (!script) {
        script = document.createElement('script')
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
        script.async = true
        script.defer = true
        script.dataset.tramaTurnstile = 'true'
        document.head.appendChild(script)
      }
      const onLoad = () => mountWidget()
      const onError = () => {
        if (!cancelled) setTurnstileStatus('error')
      }
      script.addEventListener('load', onLoad)
      script.addEventListener('error', onError)

      return () => {
        cancelled = true
        script.removeEventListener('load', onLoad)
        script.removeEventListener('error', onError)
        if (turnstileWidgetIdRef.current && window.turnstile) {
          try {
            window.turnstile.remove(turnstileWidgetIdRef.current)
          } catch {
            // Ignore cleanup errors
          }
          turnstileWidgetIdRef.current = null
        }
      }
    }

    return () => {
      cancelled = true
      if (turnstileWidgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(turnstileWidgetIdRef.current)
        } catch {
          // Ignore cleanup errors
        }
        turnstileWidgetIdRef.current = null
      }
    }
  }, [captchaData?.turnstileSiteKey, dark, step])

  // Live countdown ticker for temporary bans & OTP resend cooldown
  useEffect(() => {
    if ((!banState || banState.isPermanent || banState.remainingSec <= 0) && resendCooldown <= 0) {
      return undefined
    }

    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0))
      setBanState((prev) => {
        if (!prev || prev.isPermanent) return prev
        if (prev.remainingSec <= 1) return null
        return { ...prev, remainingSec: prev.remainingSec - 1 }
      })
    }, 1000)

    return () => window.clearInterval(timer)
  }, [banState, resendCooldown])

  const handleSecurityError = (err, shouldRefreshCaptcha = false) => {
    if (err.code === 'PERMANENT_BAN' || err.code === 'TEMPORARY_BAN') {
      setBanState({
        isPermanent: Boolean(err.details?.isPermanent),
        scope: err.details?.scope || 'ACCOUNT',
        strikeCount: err.details?.strikeCount || 1,
        remainingSec: err.retryAfter || 0,
      })
      setErrorMessage(err.message)
      return
    }

    if (err.code === 'RATE_LIMITED' || err.code === 'NETWORK_OFFLINE' || err.code === 'SECURITY_FAIL_CLOSED') {
      setErrorMessage(err.message)
    } else if (step === 'otp') {
      setErrorMessage('The provided verification details are incorrect or expired. Please try again.')
    } else {
      setErrorMessage('The provided credentials or verification details are incorrect. Please try again.')
    }

    if (shouldRefreshCaptcha) {
      loadCaptcha({ clearError: false })
    }
  }

  const handleStep1Submit = async (e) => {
    e.preventDefault()
    if (banState) return

    setSubmitting(true)
    setErrorMessage('')
    setStatusMessage('')

    try {
      const dwellMs = Date.now() - formLoadedAtRef.current
      const result = await authApi.loginStep1({
        email,
        password,
        captchaToken: captchaData?.selfHosted?.challengeToken || '',
        captchaAnswer,
        turnstileToken,
        website: websiteHoneypot,
        dwellMs,
      })

      setChallengeToken(result.challengeToken)
      setMaskedEmail(result.maskedEmail)
      setDemoOtpPreview(result.demoOtpPreview || '')
      setOtp('')
      setResendCooldown(45)
      setStep('otp')
      formLoadedAtRef.current = Date.now()
      setStatusMessage(
        result.demoOtpPreview
          ? `Portfolio Demo Mode active — a 6-digit verification code was generated and previewed below.`
          : `A 6-digit verification code was sent to ${result.maskedEmail}.`,
      )
    } catch (err) {
      handleSecurityError(err, true)
    } finally {
      setSubmitting(false)
    }
  }

  const handleStep2Submit = async (e) => {
    e.preventDefault()
    if (banState) return

    setSubmitting(true)
    setErrorMessage('')
    setStatusMessage('')

    try {
      const dwellMs = Date.now() - formLoadedAtRef.current
      const session = await authApi.verifyOtpStep2({
        challengeToken,
        otp,
        website: websiteHoneypot,
        dwellMs,
      })
      onAuthenticated(session)
    } catch (err) {
      handleSecurityError(err, false)
    } finally {
      setSubmitting(false)
    }
  }

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || submitting || !challengeToken) return
    setSubmitting(true)
    setErrorMessage('')
    setStatusMessage('')
    try {
      const res = await authApi.resendOtp({ challengeToken })
      if (res?.demoOtpPreview) {
        setDemoOtpPreview(res.demoOtpPreview)
      }
      setResendCooldown(45)
      setStatusMessage(
        res?.demoOtpPreview
          ? 'A fresh 6-digit verification code was generated and previewed below.'
          : `A fresh verification code was sent to ${maskedEmail}.`,
      )
    } catch (err) {
      handleSecurityError(err, false)
    } finally {
      setSubmitting(false)
    }
  }

  const captchaSvgDataUrl = captchaData?.selfHosted?.svg
    ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
        captchaData.selfHosted.svg.replaceAll('currentColor', dark ? '#f5f3ee' : '#141414'),
      )}`
    : null

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <header className="flex min-h-[73px] items-center justify-between border-b border-line px-5 sm:px-10">
        <button
          type="button"
          onClick={() => switchView(false)}
          aria-label="Return to TRAMA storefront"
          className="inline-flex min-h-11 items-center"
        >
          <BrandLogo variant="header" />
        </button>

        <div className="flex items-center gap-3">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => switchView(false)}
            className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted hover:text-ink"
          >
            Storefront <AppIcon name="diagonal" size={15} />
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[460px] flex-1 flex-col justify-center px-5 py-12">
        <div className="border border-line bg-paper p-6 sm:p-10">
          <p className="flex items-center gap-2 text-xs font-semibold tracking-[.2em] text-earth uppercase">
            <AppIcon name="shield" size={14} /> TRAMA / Studio Security
          </p>

          <h1 className="mt-3 font-serif text-5xl leading-none font-medium tracking-tight">
            {step === 'credentials' ? 'Admin Sign In' : 'Verify Code'}
          </h1>

          <p className="mt-3 text-sm leading-6 text-muted">
            {step === 'credentials'
              ? 'Restricted to authorized TRAMA Studio administrators. Two-step email verification is enforced.'
              : `Enter the single-use 6-digit code dispatched to ${maskedEmail}.`}
          </p>

          {banState && (
            <div
              role="alert"
              className="mt-6 border border-[#783d37]/40 bg-[#f2e0de] p-4 text-sm text-[#783d37]"
            >
              <p className="font-semibold">
                {banState.isPermanent
                  ? `Permanent ${banState.scope} Restriction`
                  : `Temporary ${banState.scope} Lockout (Strike ${banState.strikeCount})`}
              </p>
              <p className="mt-1">
                {banState.isPermanent
                  ? 'Access from this device/account has been permanently blocked following repeated violations.'
                  : `Please wait ${formatCountdown(banState.remainingSec)} before attempting sign-in again.`}
              </p>
            </div>
          )}

          {errorMessage && !banState && (
            <div
              role="alert"
              className={`mt-5 border px-4 py-3 text-sm ${
                dark
                  ? 'border-[#9f2b2b]/60 bg-[#251212] text-[#f2b8b5]'
                  : 'border-[#9f2b2b]/35 bg-[#fceeee] text-[#783d37]'
              }`}
            >
              {errorMessage}
            </div>
          )}

          {statusMessage && (
            <p role="status" className="mt-5 border border-line bg-panel px-4 py-3 text-sm text-ink">
              {statusMessage}
            </p>
          )}

          {step === 'credentials' ? (
            <form onSubmit={handleStep1Submit} className="mt-7 space-y-5">
              {/* Hidden honeypot field — invisible to humans, traps automated bots */}
              <div className="sr-only" aria-hidden="true">
                <label htmlFor="trama-hp-website">Website</label>
                <input
                  id="trama-hp-website"
                  name="website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={websiteHoneypot}
                  onChange={(e) => setWebsiteHoneypot(e.target.value)}
                />
              </div>

              <label className="block text-sm text-ink">
                Admin Email
                <input
                  name="email"
                  type="email"
                  autoComplete="username"
                  required
                  disabled={Boolean(banState) || submitting}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={`${UI_CLASSES.input} mt-2`}
                  placeholder="admin@trama-atelier.com"
                />
              </label>

              <label className="block text-sm text-ink">
                Password
                <input
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  disabled={Boolean(banState) || submitting}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`${UI_CLASSES.input} mt-2`}
                  placeholder="••••••••••••"
                />
              </label>

              {/* Layer 1 Captcha Verification */}
              <div className="border-t border-line pt-5">
                <div className="flex items-center justify-between text-sm">
                  <span>Security Verification</span>
                  <button
                    type="button"
                    disabled={captchaLoading || Boolean(banState)}
                    onClick={() => loadCaptcha({ clearError: true })}
                    className="inline-flex min-h-11 items-center gap-1.5 text-xs text-muted hover:text-ink"
                  >
                    <AppIcon name="refresh" size={15} /> Refresh
                  </button>
                </div>

                {captchaData?.turnstileSiteKey && (
                  <div className="mt-2 space-y-2">
                    <div ref={turnstileContainerRef} />
                    {turnstileStatus === 'loading' && (
                      <p className="text-xs text-muted">Completing Cloudflare security check…</p>
                    )}
                    {turnstileStatus === 'error' && (
                      <p className="text-xs text-earth">
                        Cloudflare verification widget could not load. Check hostname settings or click Refresh.
                      </p>
                    )}
                  </div>
                )}

                {captchaSvgDataUrl && (
                  <div className="mt-2 space-y-3">
                    <div className="flex items-center justify-center border border-line bg-panel px-4 py-2">
                      <img
                        src={captchaSvgDataUrl}
                        alt="Captcha security characters"
                        className="h-14 w-auto select-none"
                      />
                    </div>
                    <input
                      aria-label="Enter security characters"
                      type="text"
                      required
                      maxLength={8}
                      autoComplete="off"
                      disabled={Boolean(banState) || submitting}
                      value={captchaAnswer}
                      onChange={(e) => setCaptchaAnswer(e.target.value.toUpperCase())}
                      placeholder="Enter the 6 characters above"
                      className={`${UI_CLASSES.input} tracking-[.2em] uppercase`}
                    />
                  </div>
                )}

                {captchaLoading && !captchaSvgDataUrl && (
                  <p className="mt-2 text-xs text-muted">Loading security challenge…</p>
                )}
              </div>

              <button
                type="submit"
                disabled={
                  Boolean(banState) ||
                  submitting ||
                  captchaLoading ||
                  (Boolean(captchaData?.turnstileSiteKey) && !turnstileToken)
                }
                className={`${UI_CLASSES.primary} w-full`}
              >
                <AppIcon name="lock" size={16} />
                {submitting
                  ? 'Verifying…'
                  : Boolean(captchaData?.turnstileSiteKey) && !turnstileToken
                    ? 'Waiting for Security Check…'
                    : 'Continue to Verification'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleStep2Submit} className="mt-7 space-y-5">
              {demoOtpPreview && (
                <div
                  role="note"
                  className="border border-earth/40 bg-panel p-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold tracking-[.18em] text-earth uppercase">
                        Portfolio Demo · 2FA Code
                      </p>
                      <p className="mt-1 font-mono text-2xl font-semibold tracking-[.3em] text-ink">
                        {demoOtpPreview}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOtp(demoOtpPreview)}
                      className={UI_CLASSES.outline}
                    >
                      Fill code
                    </button>
                  </div>
                  <p className="mt-2 text-xs text-muted">
                    Displayed for portfolio reviewers while real PostgreSQL 2FA verification runs.
                  </p>
                </div>
              )}

              <label className="block text-sm text-ink">
                6-Digit Email Code
                <input
                  name="otp"
                  type="text"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  autoComplete="one-time-code"
                  autoFocus
                  required
                  disabled={Boolean(banState) || submitting}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className={`${UI_CLASSES.input} mt-2 text-center font-mono text-xl tracking-[.35em]`}
                />
              </label>

              <button
                type="submit"
                disabled={Boolean(banState) || submitting || otp.length !== 6}
                className={`${UI_CLASSES.primary} w-full`}
              >
                <AppIcon name="check" size={17} />
                {submitting ? 'Confirming…' : 'Confirm & Enter Studio'}
              </button>

              <div className="flex items-center justify-between pt-1 text-sm">
                <button
                  type="button"
                  disabled={resendCooldown > 0 || submitting || Boolean(banState)}
                  onClick={handleResendOtp}
                  className="min-h-11 text-earth underline underline-offset-4 disabled:text-muted disabled:no-underline"
                >
                  {resendCooldown > 0 ? `Resend code (${resendCooldown}s)` : 'Resend code'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStep('credentials')
                    setChallengeToken('')
                    setDemoOtpPreview('')
                    setOtp('')
                    setErrorMessage('')
                    setStatusMessage('')
                    loadCaptcha()
                  }}
                  className="min-h-11 text-muted hover:text-ink"
                >
                  Back to sign in
                </button>
              </div>
            </form>
          )}
        </div>

        <p className="mt-5 text-center text-xs text-muted">
          Protected by device-bound sessions, intelligent anti-spam defense, and progressive lockout.
        </p>
      </main>
    </div>
  )
}
