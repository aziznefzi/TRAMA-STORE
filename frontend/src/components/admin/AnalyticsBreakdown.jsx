import { useStore } from '../../context/StoreContext'
import { formatMoney } from '../../data/catalog'

const STATUS_ROWS = [
  ['PENDING', 'Pending'],
  ['CONFIRMED', 'Confirmed'],
  ['SHIPPED', 'Shipped'],
  ['DELIVERED', 'Delivered'],
  ['CANCELLED', 'Cancelled'],
]

export default function AnalyticsBreakdown() {
  const { analytics } = useStore()
  if (!analytics) return null

  const totalOrders = Math.max(1, analytics.kpis?.totalOrders || 0)
  const breakdown = analytics.statusBreakdown || {}
  const topProducts = analytics.topProducts || []
  const sec = analytics.securitySummary

  return (
    <div className="mt-5 grid gap-5 lg:grid-cols-2">
      {/* Order Status Breakdown + Security Telemetry */}
      <section className="border border-line bg-paper p-5 sm:p-6">
        <h2 className="font-serif text-3xl">Order Status Breakdown</h2>
        <p className="mt-1 text-sm text-muted">
          Distribution across the last {analytics.periodDays} days
        </p>

        <div className="mt-5 space-y-3">
          {STATUS_ROWS.map(([key, label]) => {
            const count = breakdown[key] || 0
            const pct = analytics.kpis?.totalOrders ? Math.round((count / totalOrders) * 100) : 0
            return (
              <div key={key} className="space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-ink">{label}</span>
                  <span className="text-muted">
                    {count} ({pct}%)
                  </span>
                </div>
                <div className="h-1.5 w-full bg-panel">
                  <div className="h-full bg-earth transition-all" style={{ width: `${pct}%` }} />
                </div>
              </div>
            )
          })}
        </div>

        {sec && (
          <div className="mt-6 grid grid-cols-3 gap-3 border-t border-line pt-4 text-xs">
            <div>
              <p className="text-muted">Active Bans</p>
              <p className="mt-1 text-lg font-semibold text-ink">{sec.activeBans}</p>
            </div>
            <div>
              <p className="text-muted">Soft Throttled</p>
              <p className="mt-1 text-lg font-semibold text-ink">
                {sec.antiSpam?.totalSoftThrottled ?? 0}
              </p>
            </div>
            <div>
              <p className="text-muted">Blocked Attacks</p>
              <p className="mt-1 text-lg font-semibold text-earth">
                {sec.antiSpam?.totalEscalatedSevere ?? 0}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Top Selling Pieces */}
      <section className="border border-line bg-paper p-5 sm:p-6">
        <h2 className="font-serif text-3xl">Top Performing Pieces</h2>
        <p className="mt-1 text-sm text-muted">Ranked by net revenue in the selected window</p>

        {topProducts.length ? (
          <ul className="mt-5 divide-y divide-line">
            {topProducts.map((item) => (
              <li
                key={item.productName}
                className="flex items-center justify-between gap-3 py-3 text-sm first:pt-0"
              >
                <div>
                  <p className="font-medium text-ink">{item.productName}</p>
                  <p className="text-xs text-muted">{item.unitsSold} units sold</p>
                </div>
                <span className="font-semibold text-ink">{formatMoney(item.revenue)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-6 text-sm text-muted">
            No completed product sales recorded in this period yet.
          </p>
        )}
      </section>
    </div>
  )
}
