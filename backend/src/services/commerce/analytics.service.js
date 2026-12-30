export function createAnalyticsService({ db, antiSpamService }) {
  async function getOverview({ days = 30 } = {}) {
    const clampedDays = Math.min(Math.max(1, Number(days) || 30), 365)
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    start.setDate(start.getDate() - (clampedDays - 1))

    const [periodOrders, products, activeBansCount] = await Promise.all([
      db.order.findMany({
        where: { createdAt: { gte: start } },
        include: { items: true },
        orderBy: { createdAt: 'desc' },
      }),
      db.product.findMany({
        include: { variants: true },
      }),
      db.securityBan.count({
        where: {
          revokedAt: null,
          OR: [{ isPermanent: true }, { expiresAt: { gt: new Date() } }],
        },
      }),
    ])

    const nonCancelled = periodOrders.filter((o) => o.status !== 'CANCELLED')
    const totalRevenueCents = nonCancelled.reduce((sum, o) => sum + o.totalCents, 0)
    const averageOrderValueCents = nonCancelled.length
      ? Math.round(totalRevenueCents / nonCancelled.length)
      : 0

    const statusBreakdown = {
      PENDING: 0,
      CONFIRMED: 0,
      SHIPPED: 0,
      DELIVERED: 0,
      CANCELLED: 0,
    }
    for (const order of periodOrders) {
      if (statusBreakdown[order.status] !== undefined) {
        statusBreakdown[order.status] += 1
      }
    }

    // Stock health
    let lowStockCount = 0
    let outOfStockCount = 0
    for (const p of products) {
      for (const v of p.variants) {
        if (v.stock === 0) outOfStockCount += 1
        else if (v.stock <= 2) lowStockCount += 1
      }
    }

    // Top products by revenue
    const productStatsMap = new Map()
    for (const order of nonCancelled) {
      for (const item of order.items) {
        const key = item.productName
        const cur = productStatsMap.get(key) || {
          productName: item.productName,
          unitsSold: 0,
          revenueCents: 0,
        }
        cur.unitsSold += item.quantity
        cur.revenueCents += item.lineTotalCents
        productStatsMap.set(key, cur)
      }
    }
    const topProducts = Array.from(productStatsMap.values())
      .sort((a, b) => b.revenueCents - a.revenueCents)
      .slice(0, 6)
      .map((entry) => ({
        productName: entry.productName,
        unitsSold: entry.unitsSold,
        revenue: Number((entry.revenueCents / 100).toFixed(2)),
      }))

    // 7-bucket timeline matching TRAMA RevenueChart
    const timeline = Array.from({ length: 7 }, (_, i) => {
      const since = ((clampedDays - 1) * (6 - i)) / 6
      const from = new Date()
      from.setHours(0, 0, 0, 0)
      from.setDate(from.getDate() - Math.round(since))

      const to = new Date(from)
      to.setDate(
        to.getDate() +
          (i === 6 ? 1 : Math.round(since) - Math.round(((clampedDays - 1) * (5 - i)) / 6)),
      )

      const bucketOrders = periodOrders.filter((o) => {
        const t = new Date(o.createdAt)
        return t >= from && t < to
      })

      const revenueCents = bucketOrders.reduce(
        (sum, o) => sum + (o.status === 'CANCELLED' ? 0 : o.totalCents),
        0,
      )

      return {
        date: new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(from),
        revenue: Number((revenueCents / 100).toFixed(2)),
        orders: bucketOrders.length,
      }
    })

    return {
      periodDays: clampedDays,
      kpis: {
        totalRevenue: Number((totalRevenueCents / 100).toFixed(2)),
        totalOrders: periodOrders.length,
        pendingOrders: statusBreakdown.PENDING,
        confirmedOrders: statusBreakdown.CONFIRMED,
        deliveredOrders: statusBreakdown.DELIVERED,
        cancelledOrders: statusBreakdown.CANCELLED,
        averageOrderValue: Number((averageOrderValueCents / 100).toFixed(2)),
        totalProducts: products.length,
        lowStockCount,
        outOfStockCount,
      },
      statusBreakdown,
      topProducts,
      timeline,
      securitySummary: {
        activeBans: activeBansCount,
        antiSpam: antiSpamService.getTelemetrySnapshot(),
      },
    }
  }

  return Object.freeze({ getOverview })
}
