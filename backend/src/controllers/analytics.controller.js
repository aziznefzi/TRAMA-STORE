export function createAnalyticsController({ analyticsService }) {
  async function getOverview(req, res, next) {
    try {
      const overview = await analyticsService.getOverview({ days: req.query.days })
      return res.status(200).json({ ok: true, data: overview })
    } catch (err) {
      return next(err)
    }
  }

  return Object.freeze({ getOverview })
}
