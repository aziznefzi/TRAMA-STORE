import { Resend } from 'resend'
import { logger } from '../../utils/logger.util.js'

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

/**
 * Owned by: trama-auth + trama-security
 *
 * Resend Email Delivery Service for:
 *   1. Admin 2FA Login Verification Codes (6-digit OTP)
 *   2. Admin Security Lockout / Progressive Ban Alerts
 */
export function createMailerService({ env }) {
  const resendClient = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null

  async function sendEmail({ to, subject, html, text, devMeta = null }) {
    if (!resendClient) {
      if (env.NODE_ENV === 'production') {
        throw new Error('RESEND_API_KEY is required in production')
      }
      if (env.NODE_ENV === 'development') {
        logger.warn('RESEND_API_KEY not set — development email preview only', {
          to,
          subject,
          preview: devMeta,
        })
      }
      return { delivered: false, mode: env.NODE_ENV, preview: devMeta }
    }

    const { data, error } = await resendClient.emails.send({
      from: env.RESEND_FROM_EMAIL,
      to: [to],
      subject,
      html,
      text,
    })

    if (error) {
      logger.error('Resend email dispatch failed', { subject, error: error.message })
      throw new Error('Unable to dispatch security verification email')
    }

    return { delivered: true, id: data?.id }
  }

  async function sendAdminOtpEmail({ to, otp, expiresMinutes = 5, requestId = null }) {
    const subject = 'TRAMA Studio — Your Admin Verification Code'
    const text = [
      'TRAMA STUDIO SECURITY',
      '',
      `Your single-use verification code is: ${otp}`,
      '',
      `This code expires in ${expiresMinutes} minutes and is bound to the device that initiated sign-in.`,
      'If you did not attempt to sign in to TRAMA Studio Admin, ignore this email and review your Security Audit Log immediately.',
    ].join('\n')

    const html = `
      <div style="background:#f8f7f4;padding:40px 20px;font-family:Inter,Arial,sans-serif;color:#141414;">
        <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e6e4df;padding:40px 36px;">
          <p style="margin:0 0 8px;font-size:11px;letter-spacing:0.22em;text-transform:uppercase;color:#8c5a3c;font-weight:600;">
            TRAMA / STUDIO SECURITY
          </p>
          <h1 style="margin:0 0 20px;font-family:Georgia,serif;font-size:30px;font-weight:500;color:#141414;">
            Verify your sign-in
          </h1>
          <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#6b6863;">
            Enter the single-use 6-digit verification code below to complete your TRAMA Studio Admin login.
          </p>
          <div style="background:#f0ede7;border:1px solid #e6e4df;padding:20px;text-align:center;margin:0 0 24px;">
            <span style="font-family:monospace;font-size:34px;letter-spacing:0.35em;font-weight:700;color:#141414;">
              ${escapeHtml(otp)}
            </span>
          </div>
          <p style="margin:0 0 8px;font-size:13px;line-height:1.6;color:#6b6863;">
            Expires in <strong>${escapeHtml(expiresMinutes)} minutes</strong>. Bound strictly to the originating device.
          </p>
          <p style="margin:16px 0 0;padding-top:16px;border-top:1px solid #e6e4df;font-size:12px;color:#6b6863;">
            If you did not request this code, someone may have entered your credentials. Review your security alerts immediately.
            ${requestId ? `<br/>Reference: ${escapeHtml(requestId)}` : ''}
          </p>
        </div>
      </div>
    `

    return sendEmail({
      to,
      subject,
      html,
      text,
      devMeta: env.NODE_ENV === 'development' ? { otpCodeForLocalDevOnly: otp } : null,
    })
  }

  async function sendSecurityAlertEmail({
    to,
    title,
    reason,
    scope,
    strikeCount,
    isPermanent,
    expiresAt,
  }) {
    const subject = `TRAMA Security Alert — ${title}`
    const durationText = isPermanent
      ? 'PERMANENT'
      : `Temporary until ${expiresAt || 'cooldown ends'}`

    const text = [
      `TRAMA SECURITY ALERT: ${title}`,
      `Scope: ${scope}`,
      `Strike: ${strikeCount}`,
      `Duration: ${durationText}`,
      `Reason: ${reason}`,
    ].join('\n')

    const html = `
      <div style="background:#f8f7f4;padding:32px 20px;font-family:Inter,Arial,sans-serif;color:#141414;">
        <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e6e4df;padding:32px;">
          <p style="margin:0 0 8px;font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:#9f2b2b;font-weight:600;">
            TRAMA / SECURITY ALERT
          </p>
          <h2 style="margin:0 0 16px;font-family:Georgia,serif;font-size:26px;font-weight:500;">
            ${escapeHtml(title)}
          </h2>
          <p style="margin:0 0 6px;font-size:14px;"><strong>Scope:</strong> ${escapeHtml(scope)}</p>
          <p style="margin:0 0 6px;font-size:14px;"><strong>Strike Level:</strong> ${escapeHtml(strikeCount)}</p>
          <p style="margin:0 0 6px;font-size:14px;"><strong>Status:</strong> ${escapeHtml(durationText)}</p>
          <p style="margin:12px 0 0;font-size:13px;color:#6b6863;"><strong>Reason:</strong> ${escapeHtml(reason)}</p>
        </div>
      </div>
    `

    return sendEmail({ to, subject, html, text })
  }

  return Object.freeze({
    sendAdminOtpEmail,
    sendSecurityAlertEmail,
  })
}
