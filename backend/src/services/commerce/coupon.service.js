import { AppError } from '../../utils/errors.util.js'

export function createCouponService({ db, auditService }) {
  async function validateCouponCode(rawCode) {
    const code = String(rawCode || '').trim().toUpperCase()
    const coupon = await db.coupon.findUnique({ where: { code } })

    if (!coupon || !coupon.isActive) {
      return { valid: false, code, discountPercent: 0 }
    }

    return {
      valid: true,
      code: coupon.code,
      discountPercent: coupon.discountPercent,
    }
  }

  async function listCoupons() {
    return db.coupon.findMany({ orderBy: { createdAt: 'asc' } })
  }

  async function toggleCoupon(rawCode, { deviceContext, requestId } = {}) {
    const code = String(rawCode || '').trim().toUpperCase()
    const existing = await db.coupon.findUnique({ where: { code } })
    if (!existing) {
      throw new AppError('Coupon not found.', { statusCode: 404, code: 'COUPON_NOT_FOUND' })
    }

    const updated = await db.coupon.update({
      where: { id: existing.id },
      data: { isActive: !existing.isActive },
    })

    await auditService.record({
      eventType: 'COUPON_TOGGLED',
      severity: 'INFO',
      deviceHash: deviceContext?.deviceHash || null,
      networkHash: deviceContext?.networkHash || null,
      requestId,
      metadata: { code: updated.code, isActive: updated.isActive },
    })

    return updated
  }

  return Object.freeze({
    validateCouponCode,
    listCoupons,
    toggleCoupon,
  })
}
