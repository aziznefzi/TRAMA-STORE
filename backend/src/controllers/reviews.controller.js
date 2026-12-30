export function createReviewsController({ reviewService }) {
  async function listFeatured(_req, res, next) {
    try {
      const data = await reviewService.listFeaturedReviews()
      return res.status(200).json({ ok: true, data })
    } catch (err) {
      return next(err)
    }
  }

  async function create(req, res, next) {
    try {
      const review = await reviewService.createGuestReview(req.body, {
        deviceContext: req.deviceContext,
        requestId: req.requestId,
      })
      return res.status(201).json({ ok: true, data: { review } })
    } catch (err) {
      return next(err)
    }
  }

  async function listAdmin(req, res, next) {
    try {
      const data = await reviewService.listAdminReviews({
        rating: req.query.rating,
        featured: req.query.featured,
        limit: req.query.limit,
      })
      return res.status(200).json({ ok: true, data })
    } catch (err) {
      return next(err)
    }
  }

  async function setFeatured(req, res, next) {
    try {
      const data = await reviewService.setFeaturedReviews(req.body.reviewIds, {
        deviceContext: req.deviceContext,
        requestId: req.requestId,
      })
      return res.status(200).json({ ok: true, data })
    } catch (err) {
      return next(err)
    }
  }

  async function remove(req, res, next) {
    try {
      const result = await reviewService.deleteReview(req.params.id, {
        deviceContext: req.deviceContext,
        requestId: req.requestId,
      })
      return res.status(200).json({ ok: true, data: result })
    } catch (err) {
      return next(err)
    }
  }

  return Object.freeze({
    listFeatured,
    create,
    listAdmin,
    setFeatured,
    remove,
  })
}
