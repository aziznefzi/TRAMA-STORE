export function createCouponsController({ couponService }) {
  async function validate(req, res, next) {
    try {
      const result = await couponService.validateCouponCode(req.body.code)
      return res.status(200).json({ ok: true, data: result })
    } catch (err) {
      return next(err)
    }
  }

  async function list(_req, res, next) {
    try {
      const coupons = await couponService.listCoupons()
      return res.status(200).json({ ok: true, data: { coupons } })
    } catch (err) {
      return next(err)
    }
  }

  async function toggle(req, res, next) {
    try {
      const coupon = await couponService.toggleCoupon(req.params.code, {
        deviceContext: req.deviceContext,
        requestId: req.requestId,
      })
      return res.status(200).json({ ok: true, data: { coupon } })
    } catch (err) {
      return next(err)
    }
  }

  return Object.freeze({
    validate,
    list,
    toggle,
  })
}
